import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { RoleName } from "@prisma/client";
import { resolve4 } from "dns/promises";
import { isIP } from "net";
import { extname } from "path";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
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
  @IsIn(["UPLOAD", "DIRECT_URL", "YOUTUBE"]) sourceType!: string;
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
class UpdateVodDto {
  @IsOptional() @IsString() @MinLength(2) title?: string;
  @IsOptional() @IsIn(["MOVIE", "SERIES", "SEASON", "EPISODE"]) kind?: string;
  @IsOptional() @IsIn(["UPLOAD", "DIRECT_URL", "YOUTUBE"]) sourceType?: string;
  @IsOptional() @IsString() @MinLength(1) path?: string;
  @IsOptional() @IsString() description?: string | null;
  @IsOptional() @IsString() posterUrl?: string | null;
  @IsOptional() @IsBoolean() reprocess?: boolean;
  @IsOptional() @IsArray() @ArrayMaxSize(100) @IsUUID("4", { each: true }) packageIds?: string[];
}
class UpdateRecordingDto {
  @IsOptional() @IsString() @MinLength(2) title?: string;
  @IsOptional() @IsInt() @Min(1) @Max(365) retentionDays?: number;
}
const slug = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);

function ipv4Number(ip: string) {
  return ip.split(".").reduce((value, part) => (value << 8) + Number(part), 0) >>> 0;
}
function inCidr(ip: string, cidr: string) {
  const [network, bitsRaw] = cidr.split("/");
  if (isIP(ip) !== 4 || isIP(network) !== 4) return false;
  const bits = Number(bitsRaw);
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (ipv4Number(ip) & mask) === (ipv4Number(network) & mask);
}
function youtubeHost(hostname: string) {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return host === "youtu.be" || host === "youtube.com" || host.endsWith(".youtube.com");
}
export async function validateVodLocation(location: string, sourceType: string) {
  if (location.length > 2048 || /[\r\n\0]/.test(location))
    throw new BadRequestException("Invalid media location");
  if (sourceType === "UPLOAD") {
    if (/^(?:[a-z]+:|[\\/])|(?:^|[\\/])\.\.(?:[\\/]|$)/i.test(location))
      throw new BadRequestException("Uploaded media must use a safe relative path");
    return location;
  }
  let parsed: URL;
  try {
    parsed = new URL(location);
  } catch {
    throw new BadRequestException("Malformed media URL");
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password)
    throw new BadRequestException("Remote media must use HTTPS without inline credentials");
  if (sourceType === "YOUTUBE" && !youtubeHost(parsed.hostname))
    throw new BadRequestException("YouTube media must use a youtube.com or youtu.be URL");
  const addresses = isIP(parsed.hostname) === 4
    ? [parsed.hostname]
    : isIP(parsed.hostname)
      ? []
      : await resolve4(parsed.hostname).catch(() => []);
  if (!addresses.length) throw new BadRequestException("Media hostname could not be resolved");
  const blocked = [
    "0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8",
    "169.254.0.0/16", "172.16.0.0/12", "192.168.0.0/16", "224.0.0.0/4",
  ];
  if (addresses.some((address) => blocked.some((cidr) => inCidr(address, cidr))))
    throw new BadRequestException("Private, local, and metadata media targets are blocked");
  return parsed.toString();
}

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
  @Post("vod/upload")
  @UseInterceptors(
    FileInterceptor("file", {
      dest: process.env.VOD_IMPORT_ROOT || "/var/lib/tayo/import",
      limits: {
        fileSize: Number(process.env.VOD_UPLOAD_MAX_MB || 4096) * 1024 * 1024,
        files: 1,
      },
      fileFilter: (_request, file, callback) => {
        const allowed = [".mp4", ".mkv", ".mov", ".m4v", ".ts", ".webm"];
        callback(
          allowed.includes(extname(file.originalname).toLowerCase())
            ? null
            : new BadRequestException("Supported uploads: MP4, MKV, MOV, M4V, TS, WEBM"),
          allowed.includes(extname(file.originalname).toLowerCase()),
        );
      },
    }),
  )
  uploadVod(@UploadedFile() file: any) {
    if (!file) throw new BadRequestException("A media file is required");
    return {
      path: file.filename,
      originalName: file.originalname,
      sizeBytes: String(file.size),
    };
  }
  @Roles(RoleName.OPERATOR)
  @Post("vod")
  async createVod(@Body() dto: VodDto) {
    const { packageIds, ...data } = dto;
    data.path = await validateVodLocation(data.path, data.sourceType);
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
  @Roles(RoleName.OPERATOR)
  @Patch("vod/:id")
  async updateVod(@Param("id") id: string, @Body() dto: UpdateVodDto) {
    const existing = await this.prisma.vodItem.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("VOD item not found");
    const selectedSourceType = dto.sourceType || existing.sourceType;
    const selectedPath = dto.path || existing.path;
    await validateVodLocation(selectedPath, selectedSourceType);
    const shouldReprocess = Boolean(
      dto.reprocess ||
        (dto.path && dto.path !== existing.path) ||
        (dto.sourceType && dto.sourceType !== existing.sourceType),
    );
    if (shouldReprocess && existing.status === "PROCESSING")
      throw new BadRequestException("Wait for processing to finish before retrying");
    const { packageIds, reprocess, ...data } = dto;
    const item = await this.prisma.$transaction(async (tx) => {
      if (packageIds) {
        await tx.packageVod.deleteMany({ where: { vodItemId: id } });
        if (packageIds.length)
          await tx.packageVod.createMany({
            data: packageIds.map((packageId) => ({ packageId, vodItemId: id })),
          });
      }
      return tx.vodItem.update({
        where: { id },
        data: {
          ...data,
          ...(shouldReprocess
            ? { status: "REGISTERED", manifestPath: null }
            : {}),
        },
      });
    });
    const presented = { ...item, sizeBytes: item.sizeBytes?.toString() };
    if (!shouldReprocess) return { item: presented };
    const jobId = `vod-${id}`;
    const oldJob = await this.queues.mediaQueue.getJob(jobId);
    if (oldJob) await oldJob.remove().catch(() => undefined);
    const job = await this.queues.enqueueMedia(
      { action: "PROCESS_VOD", vodItemId: id },
      { jobId, attempts: 2, backoff: { type: "exponential", delay: 5000 } },
    );
    return { item: presented, jobId: job.id };
  }
  @Roles(RoleName.ADMIN)
  @Delete("vod/:id")
  async deleteVod(@Param("id") id: string) {
    const item = await this.prisma.vodItem.findUnique({ where: { id } });
    if (!item) throw new NotFoundException("VOD item not found");
    if (item.status === "PROCESSING")
      throw new BadRequestException("A processing VOD item cannot be deleted");
    const job = await this.queues.mediaQueue.getJob(`vod-${id}`);
    if (job) await job.remove().catch(() => undefined);
    await this.prisma.vodItem.delete({ where: { id } });
    return { deleted: true };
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
  @Roles(RoleName.OPERATOR)
  @Patch("recordings/:id")
  async updateRecording(
    @Param("id") id: string,
    @Body() dto: UpdateRecordingDto,
  ) {
    const recording = await this.prisma.recording.findUnique({ where: { id } });
    if (!recording) throw new NotFoundException("Recording not found");
    const retentionExpiresAt = dto.retentionDays
      ? new Date((recording.endsAt || recording.startsAt).getTime() + dto.retentionDays * 86400000)
      : undefined;
    const updated = await this.prisma.recording.update({
      where: { id },
      data: { title: dto.title, retentionExpiresAt },
    });
    return { ...updated, sizeBytes: updated.sizeBytes?.toString() };
  }
  @Roles(RoleName.ADMIN)
  @Delete("recordings/:id")
  async deleteRecording(@Param("id") id: string) {
    const recording = await this.prisma.recording.findUnique({ where: { id } });
    if (!recording) throw new NotFoundException("Recording not found");
    if (["RECORDING", "PROCESSING"].includes(recording.status))
      throw new BadRequestException("An active recording cannot be deleted");
    const job = await this.queues.mediaQueue.getJob(`recording-${id}`);
    if (job) await job.remove().catch(() => undefined);
    await this.prisma.recording.delete({ where: { id } });
    return { deleted: true };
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
    const now = new Date();
    const [channels, vod, recordings, advertisements] = await Promise.all([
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
      this.prisma.playerAdvertisement.findMany({
        where: {
          enabled: true,
          AND: [
            { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
            { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
          ],
        },
        select: {
          id: true,
          headline: true,
          description: true,
          imageUrl: true,
          targetUrl: true,
          buttonText: true,
        },
        orderBy: { createdAt: "desc" },
        take: 10,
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
      advertisements,
    };
  }
}
