import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ChannelStatus, DesiredState, OutputProtocol } from "@prisma/client";
import { PrismaService } from "../core/prisma.service";
import { QueueService } from "../core/queue.service";
import { validateChannelOutput } from "./output-policy";

export interface ChannelInput {
  name: string;
  number: number;
  logoUrl?: string | null;
  epgId?: string;
  categoryId?: string | null;
  profileId: string;
  serverId?: string;
  outputProtocol?: OutputProtocol;
  outputUrl?: string;
  sourceIds: string[];
  failoverEnabled?: boolean;
  failoverAfterSec?: number;
  failoverCooldownSec?: number;
  autoReturnPrimary?: boolean;
  primaryRecoverySec?: number;
  freezeDetection?: boolean;
  silenceDetection?: boolean;
}
@Injectable()
export class ChannelsService {
  constructor(
    private prisma: PrismaService,
    private queue: QueueService,
  ) {}
  private present<T extends { outputUrl?: string | null }>(channel: T) {
    return { ...channel, outputUrl: channel.outputUrl ? "[configured]" : null };
  }
  categories() {
    return this.prisma.channelCategory.findMany({
      include: { _count: { select: { channels: true } } },
      orderBy: { name: "asc" },
    });
  }
  async createCategory(name: string) {
    const normalized = name.trim().replace(/\s+/g, " ");
    const duplicate = await this.prisma.channelCategory.findFirst({
      where: { name: { equals: normalized, mode: "insensitive" } },
    });
    if (duplicate) throw new BadRequestException("Category already exists");
    return this.prisma.channelCategory.create({ data: { name: normalized } });
  }
  async removeCategory(id: string) {
    const category = await this.prisma.channelCategory.findUnique({
      where: { id },
    });
    if (!category) throw new NotFoundException();
    return this.prisma.channelCategory.delete({ where: { id } });
  }
  async list() {
    const channels = await this.prisma.channel.findMany({
      include: {
        category: true,
        profile: true,
        sources: {
          orderBy: { priority: "asc" },
          include: {
            source: { select: { id: true, name: true, protocol: true } },
          },
        },
      },
      orderBy: { number: "asc" },
    });
    return channels.map((channel) => this.present(channel));
  }
  async get(id: string) {
    const channel = await this.prisma.channel.findUnique({
      where: { id },
      include: {
        category: true,
        profile: true,
        sources: { orderBy: { priority: "asc" }, include: { source: true } },
        events: { take: 30, orderBy: { createdAt: "desc" } },
        failovers: { take: 30, orderBy: { createdAt: "desc" } },
      },
    });
    return channel ? this.present(channel) : null;
  }
  async create(dto: ChannelInput) {
    validateChannelOutput(dto.outputProtocol, dto.outputUrl);
    const { sourceIds, ...data } = dto;
    const channel = await this.prisma.channel.create({
      data: {
        ...data,
        sources: {
          create: sourceIds.map((sourceId, priority) => ({
            sourceId,
            priority,
          })),
        },
      },
      include: { sources: true },
    });
    return this.present(channel);
  }
  async update(id: string, dto: Partial<ChannelInput>) {
    const exists = await this.prisma.channel.findUnique({ where: { id } });
    if (!exists) throw new NotFoundException();
    const selectedProtocol = dto.outputProtocol || exists.outputProtocol;
    const selectedUrl =
      dto.outputUrl !== undefined
        ? dto.outputUrl
        : dto.outputProtocol === OutputProtocol.HLS
          ? undefined
          : exists.outputUrl || undefined;
    validateChannelOutput(selectedProtocol, selectedUrl);
    const { sourceIds, ...data } = dto;
    const normalizedData = {
      ...data,
      ...(dto.outputProtocol === OutputProtocol.HLS ? { outputUrl: null } : {}),
    };
    const channel = await this.prisma.$transaction(async (tx) => {
      if (sourceIds) {
        await tx.channelSource.deleteMany({ where: { channelId: id } });
        await tx.channelSource.createMany({
          data: sourceIds.map((sourceId, priority) => ({
            channelId: id,
            sourceId,
            priority,
          })),
        });
      }
      return tx.channel.update({ where: { id }, data: normalizedData });
    });
    return this.present(channel);
  }
  async action(
    id: string,
    action: "start" | "stop" | "restart",
    userId?: string,
  ) {
    const channel = await this.prisma.channel.findUnique({ where: { id } });
    if (!channel) throw new NotFoundException();
    const desiredState =
      action === "stop" ? DesiredState.STOPPED : DesiredState.RUNNING;
    const status =
      action === "stop" ? ChannelStatus.STOPPING : ChannelStatus.STARTING;
    await this.prisma.channel.update({
      where: { id },
      data: {
        desiredState,
        status,
        statusMessage: `${action} requested`,
        ...(action === "stop" ||
        (action === "start" && channel.desiredState === "STOPPED")
          ? { activeSourceId: null }
          : {}),
      },
    });
    const job = await this.queue.enqueue(id, action, userId);
    return { accepted: true, jobId: job.id, status };
  }
  async metrics(id: string) {
    const rows = await this.prisma.streamMetric.findMany({
      where: { channelId: id },
      orderBy: { collectedAt: "desc" },
      take: 120,
    });
    return rows.map((row) => ({ ...row, id: row.id.toString() }));
  }
  async bulk(channelIds: string[], requested: string, userId?: string) {
    if (!(["start", "stop", "restart"] as string[]).includes(requested))
      throw new BadRequestException("Unsupported bulk action");
    const action = requested as "start" | "stop" | "restart";
    const uniqueIds = [...new Set(channelIds)];
    const results = await Promise.allSettled(
      uniqueIds.map((id) => this.action(id, action, userId)),
    );
    return {
      action,
      accepted: results.filter((result) => result.status === "fulfilled")
        .length,
      failed: results.filter((result) => result.status === "rejected").length,
      errors: results.flatMap((result, index) =>
        result.status === "rejected"
          ? [{ channelId: uniqueIds[index], message: String(result.reason) }]
          : [],
      ),
    };
  }
  async remove(id: string) {
    const channel = await this.prisma.channel.findUnique({
      where: { id },
      select: { desiredState: true, status: true },
    });
    if (!channel) throw new NotFoundException();
    if (channel.desiredState !== DesiredState.STOPPED || channel.status !== ChannelStatus.OFFLINE)
      throw new BadRequestException(
        "Stop the channel and wait for offline status before deleting it",
      );
    return this.prisma.channel.delete({ where: { id } });
  }
}
