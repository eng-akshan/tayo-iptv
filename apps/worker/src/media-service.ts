import { PrismaClient } from "@prisma/client";
import { spawn } from "child_process";
import { mkdir, realpath, stat, rm } from "fs/promises";
import { join, resolve } from "path";
import pino from "pino";
import { pathInside, validateRemoteMediaUrl } from "./media-policy";
import { resolveYouTubeSource } from "./source-resolver";

const log = pino({ level: process.env.LOG_LEVEL || "info" });
function run(command: string, args: string[], timeoutMs: number) {
  return new Promise<{ stdout: string }>(async (resolvePromise, reject) => {
    const child = spawn(command, args, {
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
      env: { PATH: process.env.PATH || "/usr/bin:/bin" },
    });
    let stdout = "",
      stderr = "";
    child.stdout.on(
      "data",
      (data) => (stdout = (stdout + data.toString()).slice(-2_000_000)),
    );
    child.stderr.on(
      "data",
      (data) => (stderr = (stderr + data.toString()).slice(-8000)),
    );
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    child.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.once("exit", (code) => {
      clearTimeout(timer);
      code === 0
        ? resolvePromise({ stdout })
        : reject(new Error(`${command} exited ${code}: ${stderr}`));
    });
  });
}

export class MediaService {
  private cleanupTimer?: NodeJS.Timeout;
  private vodRoot = resolve(process.env.VOD_ROOT || "/var/lib/tayo/vod");
  private importRoot = resolve(
    process.env.VOD_IMPORT_ROOT || "/var/lib/tayo/import",
  );
  private recordingRoot = resolve(
    process.env.RECORDING_ROOT || "/var/lib/tayo/recordings",
  );
  constructor(private prisma: PrismaClient) {}
  async init() {
    await Promise.all([
      mkdir(this.vodRoot, { recursive: true }),
      mkdir(this.importRoot, { recursive: true }),
      mkdir(this.recordingRoot, { recursive: true }),
    ]);
    await this.cleanup();
    this.cleanupTimer = setInterval(() => void this.cleanup(), 3600000);
  }
  async processVod(vodItemId: string) {
    const item = await this.prisma.vodItem.findUnique({
      where: { id: vodItemId },
    });
    if (!item) throw new Error("VOD item not found");
    const job = await this.prisma.mediaJob.create({
      data: { type: "PROCESS_VOD", entityId: item.id, status: "RUNNING" },
    });
    try {
      let input: string;
      let inputSize = 0;
      if (item.sourceType === "UPLOAD") {
        const requested = resolve(this.importRoot, item.path);
        if (!pathInside(this.importRoot, requested))
          throw new Error("VOD source path is outside VOD_IMPORT_ROOT");
        input = await realpath(requested);
        if (!pathInside(this.importRoot, input))
          throw new Error("VOD source symlink escapes VOD_IMPORT_ROOT");
        const file = await stat(input);
        if (!file.isFile()) throw new Error("VOD source is not a regular file");
        inputSize = file.size;
      } else if (item.sourceType === "YOUTUBE") {
        await validateRemoteMediaUrl(item.path, true);
        input = await resolveYouTubeSource(item.path);
      } else if (item.sourceType === "DIRECT_URL") {
        input = await validateRemoteMediaUrl(item.path);
      } else {
        throw new Error("Unsupported VOD source type");
      }
      const probe = await run(
        "ffprobe",
        [
          "-v",
          "error",
          "-show_entries",
          "format=duration,size",
          "-of",
          "json",
          input,
        ],
        30000,
      );
      const metadata = JSON.parse(probe.stdout);
      const output = join(this.vodRoot, item.id);
      await mkdir(output, { recursive: true });
      const manifest = join(output, "index.m3u8");
      await this.prisma.vodItem.update({
        where: { id: item.id },
        data: { status: "PROCESSING" },
      });
      await run(
        "ffmpeg",
        [
          "-hide_banner",
          "-nostdin",
          "-y",
          "-i",
          input,
          "-map",
          "0:v:0?",
          "-map",
          "0:a:0?",
          "-c",
          "copy",
          "-f",
          "hls",
          "-hls_time",
          "6",
          "-hls_playlist_type",
          "vod",
          "-hls_flags",
          "independent_segments",
          "-hls_segment_filename",
          join(output, "segment-%06d.ts"),
          manifest,
        ],
        24 * 3600000,
      );
      await this.prisma.$transaction([
        this.prisma.vodItem.update({
          where: { id: item.id },
          data: {
            status: "READY",
            manifestPath: manifest,
            durationSeconds: Math.round(Number(metadata.format?.duration || 0)),
            sizeBytes: BigInt(metadata.format?.size || inputSize),
            publishedAt: new Date(),
          },
        }),
        this.prisma.mediaJob.update({
          where: { id: job.id },
          data: { status: "COMPLETED", progress: 100, completedAt: new Date() },
        }),
      ]);
      return { vodItemId: item.id, status: "READY" };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.prisma.$transaction([
        this.prisma.vodItem.update({
          where: { id: item.id },
          data: { status: "FAILED" },
        }),
        this.prisma.mediaJob.update({
          where: { id: job.id },
          data: { status: "FAILED", error: message, completedAt: new Date() },
        }),
      ]);
      throw error;
    }
  }
  async record(recordingId: string, durationSeconds: number) {
    const recording = await this.prisma.recording.findUnique({
      where: { id: recordingId },
      include: {
        channel: {
          include: {
            sources: {
              where: { enabled: true },
              orderBy: { priority: "asc" },
              include: { source: true },
            },
          },
        },
      },
    });
    if (!recording) throw new Error("Recording not found");
    const source =
      recording.channel.sources.find(
        (link) => link.sourceId === recording.channel.activeSourceId,
      )?.source ||
      recording.channel.sources.find((link) => link.source.enabled)?.source;
    if (!source) throw new Error("No active recording source");
    const job = await this.prisma.mediaJob.create({
      data: {
        type: "RECORD_CHANNEL",
        entityId: recording.id,
        status: "RUNNING",
      },
    });
    try {
      const output = join(this.recordingRoot, recording.id);
      await mkdir(output, { recursive: true });
      const manifest = join(output, "index.m3u8");
      await this.prisma.recording.update({
        where: { id: recording.id },
        data: { status: "RECORDING", path: output },
      });
      await run(
        "ffmpeg",
        [
          "-hide_banner",
          "-nostdin",
          "-y",
          "-i",
          source.url,
          "-t",
          String(durationSeconds),
          "-map",
          "0:v?",
          "-map",
          "0:a?",
          "-c",
          "copy",
          "-f",
          "hls",
          "-hls_time",
          "6",
          "-hls_playlist_type",
          "vod",
          "-hls_segment_filename",
          join(output, "segment-%06d.ts"),
          manifest,
        ],
        (durationSeconds + 60) * 1000,
      );
      const files = await stat(manifest);
      await this.prisma.$transaction([
        this.prisma.recording.update({
          where: { id: recording.id },
          data: {
            status: "READY",
            manifestPath: manifest,
            endsAt: new Date(),
            sizeBytes: BigInt(files.size),
          },
        }),
        this.prisma.mediaJob.update({
          where: { id: job.id },
          data: { status: "COMPLETED", progress: 100, completedAt: new Date() },
        }),
      ]);
      return { recordingId, status: "READY" };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.prisma.$transaction([
        this.prisma.recording.update({
          where: { id: recording.id },
          data: { status: "FAILED", error: message },
        }),
        this.prisma.mediaJob.update({
          where: { id: job.id },
          data: { status: "FAILED", error: message, completedAt: new Date() },
        }),
      ]);
      log.error({ recordingId, error }, "recording failed");
      throw error;
    }
  }
  private async cleanup() {
    const expired = await this.prisma.recording.findMany({
      where: { status: "READY", retentionExpiresAt: { lt: new Date() } },
    });
    for (const recording of expired) {
      const path = resolve(recording.path);
      if (pathInside(this.recordingRoot, path))
        await rm(path, { recursive: true, force: true });
      await this.prisma.recording.update({
        where: { id: recording.id },
        data: { status: "EXPIRED" },
      });
    }
  }
  close() {
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
  }
}
