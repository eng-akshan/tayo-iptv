import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Query,
} from "@nestjs/common";
import { RoleName } from "@prisma/client";
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  MinLength,
} from "class-validator";
import { Public, Roles } from "./auth/auth.decorators";
import { PrismaService } from "./core/prisma.service";
import { QueueService } from "./core/queue.service";
import { PlaybackAuthService } from "./subscribers/playback-auth.service";

class VodDto {
  @IsString() @MinLength(2) title!: string;
  @IsIn(["MOVIE", "SERIES", "SEASON", "EPISODE"]) kind!: string;
  @IsString() @MinLength(1) path!: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() posterUrl?: string;
  @IsOptional() @IsUUID() parentId?: string;
  @IsOptional() @IsInt() @Min(1) seasonNumber?: number;
  @IsOptional() @IsInt() @Min(1) episodeNumber?: number;
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID("4", { each: true })
  packageIds!: string[];
}
class RecordingDto {
  @IsUUID() channelId!: string;
  @IsString() @MinLength(2) title!: string;
  @IsDateString() startsAt!: string;
  @IsDateString() endsAt!: string;
  @IsOptional() @IsInt() @Min(1) @Max(365) retentionDays?: number;
}
const slug = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);

@Controller()
export class MediaController {
  constructor(
    private prisma: PrismaService,
    private queues: QueueService,
    private playback: PlaybackAuthService,
  ) {}
  @Get("vod")
  async vod() {
    const rows = await this.prisma.vodItem.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        packageLinks: {
          include: { package: { select: { id: true, name: true } } },
        },
        children: {
          select: { id: true, title: true, kind: true, status: true },
        },
      },
    });
    return rows.map((item) => ({
      ...item,
      sizeBytes: item.sizeBytes?.toString(),
    }));
  }
  @Roles(RoleName.OPERATOR)
  @Post("vod")
  async createVod(@Body() dto: VodDto) {
    const { packageIds, ...data } = dto;
    const base = slug(dto.title) || "media";
    const item = await this.prisma.vodItem.create({
      data: {
        ...data,
        slug: `${base}-${Date.now().toString(36)}`,
        packageLinks: {
          create: packageIds.map((packageId) => ({ packageId })),
        },
      },
    });
    const job = await this.queues.enqueueMedia(
      { action: "PROCESS_VOD", vodItemId: item.id },
      {
        jobId: `vod-${item.id}`,
        attempts: 2,
        backoff: { type: "exponential", delay: 5000 },
      },
    );
    return { item, jobId: job.id };
  }
  @Get("recordings")
  async recordings() {
    const rows = await this.prisma.recording.findMany({
      orderBy: { startsAt: "desc" },
      include: { channel: { select: { id: true, number: true, name: true } } },
    });
    return rows.map((item) => ({
      ...item,
      sizeBytes: item.sizeBytes?.toString(),
    }));
  }
  @Roles(RoleName.OPERATOR)
  @Post("recordings")
  async schedule(@Body() dto: RecordingDto) {
    const startsAt = new Date(dto.startsAt),
      endsAt = new Date(dto.endsAt),
      durationSeconds = Math.floor(
        (endsAt.getTime() - startsAt.getTime()) / 1000,
      );
    if (durationSeconds < 30 || durationSeconds > 86400)
      throw new BadRequestException(
        "Recording duration must be between 30 seconds and 24 hours",
      );
    const retentionDays =
      dto.retentionDays || Number(process.env.RECORDING_RETENTION_DAYS || 7);
    const recording = await this.prisma.recording.create({
      data: {
        channelId: dto.channelId,
        title: dto.title,
        path: "",
        startsAt,
        endsAt,
        status: "SCHEDULED",
        retentionExpiresAt: new Date(
          endsAt.getTime() + retentionDays * 86400000,
        ),
      },
    });
    const job = await this.queues.enqueueMedia(
      { action: "RECORD_CHANNEL", recordingId: recording.id, durationSeconds },
      {
        jobId: `recording-${recording.id}`,
        delay: Math.max(0, startsAt.getTime() - Date.now()),
        attempts: 2,
        backoff: { type: "exponential", delay: 10000 },
      },
    );
    return { recording, jobId: job.id };
  }
  @Get("media/jobs") jobs() {
    return this.prisma.mediaJob.findMany({
      take: 100,
      orderBy: { startedAt: "desc" },
    });
  }
  @Public()
  @Get("player/catalog")
  async catalog(@Query("token") token: string) {
    const identity = await this.playback.validate(token);
    const [channels, vod, recordings] = await Promise.all([
      this.prisma.channel.findMany({
        where: { id: { in: identity.channelIds } },
        select: {
          id: true,
          number: true,
          name: true,
          logoUrl: true,
          status: true,
          category: { select: { name: true } },
        },
        orderBy: { number: "asc" },
      }),
      this.prisma.vodItem.findMany({
        where: { id: { in: identity.vodItemIds }, status: "READY" },
        select: {
          id: true,
          title: true,
          kind: true,
          description: true,
          posterUrl: true,
          durationSeconds: true,
          parentId: true,
          seasonNumber: true,
          episodeNumber: true,
        },
        orderBy: { title: "asc" },
      }),
      this.prisma.recording.findMany({
        where: {
          channelId: { in: identity.channelIds },
          status: "READY",
          OR: [
            { retentionExpiresAt: null },
            { retentionExpiresAt: { gt: new Date() } },
          ],
        },
        select: {
          id: true,
          title: true,
          startsAt: true,
          endsAt: true,
          channel: { select: { name: true, number: true } },
        },
        orderBy: { startsAt: "desc" },
        take: 200,
      }),
    ]);
    const base = process.env.PUBLIC_BASE_URL || "http://localhost:8080",
      suffix = `?token=${encodeURIComponent(token)}`;
    return {
      channels: channels.map((item) => ({
        ...item,
        playbackUrl: `${base}/hls/${item.id}/index.m3u8${suffix}`,
      })),
      vod: vod.map((item) => ({
        ...item,
        playbackUrl: `${base}/vod/${item.id}/index.m3u8${suffix}`,
      })),
      recordings: recordings.map((item) => ({
        ...item,
        playbackUrl: `${base}/catchup/${item.id}/index.m3u8${suffix}`,
      })),
    };
  }
}
