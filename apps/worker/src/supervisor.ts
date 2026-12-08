import {
  ChannelStatus,
  InputSource,
  PrismaClient,
  SessionStatus,
} from "@prisma/client";
import { ChildProcess, spawn } from "child_process";
import { mkdir, readdir, rm, stat } from "fs/promises";
import { join } from "path";
import IORedis from "ioredis";
import pino from "pino";
import { buildFfmpegArgs } from "./ffmpeg-args";
import { Notifier } from "./notifier";
import { backupCandidates, failoverDue } from "./failover-policy";
import { TransportAnalyzer } from "./transport-analyzer";
import { ContentAnalyzer } from "./content-analyzer";
import { resolveInputSource } from "./source-resolver";

const log = pino({ level: process.env.LOG_LEVEL || "info" });
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
interface Running {
  process: ChildProcess;
  sessionId: string;
  outputDir: string;
  sourceId: string;
  sourcePriority: number;
  stopping: boolean;
  switching: boolean;
  startedAt: number;
  badSince?: number;
  lastSwitchAt: number;
  nextPrimaryProbeAt: number;
  primaryHealthySince?: number;
  freezeDetection: boolean;
  silenceDetection: boolean;
}

export class StreamSupervisor {
  private running = new Map<string, Running>();
  private healthTimer?: NodeJS.Timeout;
  private failures = new Map<string, number>();
  private transitions = new Set<string>();
  private closing = false;
  private checking = false;
  private transportAnalyzer = new TransportAnalyzer();
  private contentAnalyzer = new ContentAnalyzer();
  constructor(
    private prisma: PrismaClient,
    private redis: IORedis,
    private notifier: Notifier,
    private root = process.env.HLS_ROOT || "/var/lib/tayo/hls",
  ) {}
  async init() {
    await mkdir(this.root, { recursive: true });
    this.healthTimer = setInterval(() => void this.health(), 5000);
    await this.reconcile();
  }
  private async event(
    channelId: string,
    status: ChannelStatus,
    message: string,
    type = `CHANNEL_${status}`,
  ) {
    const current = await this.prisma.channel.findUnique({
      where: { id: channelId },
      select: { status: true },
    });
    await this.prisma.channel.update({
      where: { id: channelId },
      data: {
        status,
        statusMessage: message,
        ...(status === "ONLINE" ? { lastPacketAt: new Date() } : {}),
      },
    });
    if (current?.status !== status)
      await this.prisma.streamEvent.create({
        data: {
          channelId,
          severity:
            status === "ERROR"
              ? "CRITICAL"
              : status === "WARNING"
                ? "WARNING"
                : "INFO",
          type,
          message,
        },
      });
    await this.redis.publish(
      "tayo:events",
      JSON.stringify({
        type: "channel.status",
        channelId,
        status,
        message,
        at: new Date().toISOString(),
      }),
    );
  }
  async start(
    channelId: string,
    preferredSourceId?: string,
    switchedAt?: number,
  ) {
    if (this.running.has(channelId)) return;
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
      include: {
        profile: true,
        server: true,
        failovers: { orderBy: { createdAt: "desc" }, take: 1 },
        sources: {
          where: { enabled: true },
          orderBy: { priority: "asc" },
          include: { source: true },
        },
      },
    });
    if (!channel) throw new Error("Channel not found");
    const workerId = process.env.WORKER_ID || "worker-1";
    if (channel.server && channel.server.name !== workerId)
      throw new Error(
        `Channel is assigned to ${channel.server.name}, not ${workerId}`,
      );
    if (channel.server?.drainMode)
      throw new Error(`Worker ${workerId} is in drain mode`);
    const enabled = channel.sources.filter((link) => link.source.enabled);
    const selected =
      enabled.find(
        (link) =>
          link.sourceId === (preferredSourceId || channel.activeSourceId),
      ) || enabled[0];
    if (!selected) throw new Error("No enabled source");
    const outputDir = join(this.root, channelId);
    await rm(outputDir, { recursive: true, force: true });
    await mkdir(outputDir, { recursive: true });
    const session = await this.prisma.streamSession.create({
      data: {
        channelId,
        workerId: process.env.WORKER_ID || "worker-1",
        status: SessionStatus.STARTING,
      },
    });
    let resolvedSource: InputSource;
    try {
      resolvedSource = await resolveInputSource(selected.source);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.prisma.streamSession.update({
        where: { id: session.id },
        data: { status: SessionStatus.FAILED, endedAt: new Date(), error: message },
      });
      await this.event(
        channelId,
        ChannelStatus.ERROR,
        message,
        "SOURCE_RESOLUTION_FAILURE",
      );
      throw error;
    }
    const mediaMtxBase = process.env.MEDIAMTX_RTSP_BASE?.replace(/\/$/, "");
    const args = buildFfmpegArgs(resolvedSource, channel.profile, outputDir, {
      protocol: channel.outputProtocol,
      url: channel.outputUrl,
      mediaMtxUrl:
        process.env.MEDIAMTX_ENABLED === "true" && mediaMtxBase
          ? `${mediaMtxBase}/${channel.id}`
          : undefined,
    });
    log.info(
      {
        channelId,
        sourceId: selected.sourceId,
        args: args.map((value, index) =>
          index > 0 && args[index - 1] === "-i"
            ? "[source]"
            : /^(udp|srt|rtsp):\/\//i.test(value)
              ? "[output]"
              : value,
        ),
      },
      "starting ffmpeg",
    );
    const child = spawn("ffmpeg", args, {
      shell: false,
      stdio: ["ignore", "ignore", "pipe"],
      env: { PATH: process.env.PATH || "/usr/bin:/bin" },
    });
    const item: Running = {
      process: child,
      sessionId: session.id,
      outputDir,
      sourceId: selected.sourceId,
      sourcePriority: selected.priority,
      stopping: false,
      switching: false,
      startedAt: Date.now(),
      lastSwitchAt:
        switchedAt ?? channel.failovers[0]?.createdAt.getTime() ?? 0,
      nextPrimaryProbeAt: 0,
      freezeDetection: channel.freezeDetection,
      silenceDetection: channel.silenceDetection,
    };
    this.running.set(channelId, item);
    child.stderr?.on("data", (data: Buffer) => {
      const line = data.toString().trim();
      if (line) log.warn({ channelId, ffmpeg: line.slice(-1000) }, "ffmpeg");
    });
    child.once("spawn", async () => {
      const server = await this.prisma.server.findUnique({
        where: { name: process.env.WORKER_ID || "worker-1" },
      });
      await this.prisma.$transaction([
        this.prisma.streamSession.update({
          where: { id: session.id },
          data: { pid: child.pid, status: SessionStatus.RUNNING },
        }),
        this.prisma.channel.update({
          where: { id: channelId },
          data: {
            activeSourceId: selected.sourceId,
            lastStartedAt: new Date(),
            serverId: server?.id,
          },
        }),
      ]);
      await this.event(
        channelId,
        ChannelStatus.STARTING,
        `FFmpeg started on ${selected.source.name}; waiting for HLS`,
      );
    });
    child.once(
      "error",
      (error) => void this.exit(channelId, null, error.message),
    );
    child.once("exit", (code) => void this.exit(channelId, code, null));
  }
  async stop(channelId: string) {
    await this.terminate(channelId, false);
  }
  private async terminate(channelId: string, switching: boolean) {
    const item = this.running.get(channelId);
    if (!item) {
      if (!switching)
        await this.event(channelId, ChannelStatus.OFFLINE, "Stopped");
      return;
    }
    item.stopping = true;
    item.switching = switching;
    if (!switching)
      await this.event(channelId, ChannelStatus.STOPPING, "Stopping FFmpeg");
    item.process.kill("SIGTERM");
    await Promise.race([
      new Promise<void>((resolve) =>
        item.process.once("exit", () => resolve()),
      ),
      wait(8000),
    ]);
    if (item.process.exitCode === null) item.process.kill("SIGKILL");
    for (let i = 0; i < 20 && this.running.has(channelId); i++) await wait(100);
  }
  async restart(channelId: string) {
    await this.terminate(channelId, true);
    await this.start(channelId);
  }
  private async exit(
    channelId: string,
    code: number | null,
    error: string | null,
  ) {
    const item = this.running.get(channelId);
    if (!item) return;
    this.running.delete(channelId);
    await this.prisma.streamSession.update({
      where: { id: item.sessionId },
      data: {
        status: item.stopping ? SessionStatus.STOPPED : SessionStatus.FAILED,
        endedAt: new Date(),
        exitCode: code,
        error,
      },
    });
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
    });
    if (item.switching) return;
    if (item.stopping || channel?.desiredState === "STOPPED" || this.closing) {
      this.failures.delete(channelId);
      await this.event(channelId, ChannelStatus.OFFLINE, "Stopped");
      return;
    }
    const failures = (this.failures.get(channelId) || 0) + 1;
    this.failures.set(channelId, failures);
    const message = error || `Local FFmpeg process exited with code ${code}`;
    await this.event(
      channelId,
      ChannelStatus.ERROR,
      `${message}; recovery scheduled`,
      "LOCAL_ENGINE_FAILURE",
    );
    await this.notifier.safeSend({
      type: "STREAM_PROCESS_FAILURE",
      severity: "CRITICAL",
      message: `${channel?.name || channelId}: ${message}`,
      channelId,
      dedupeKey: `channel:${channelId}:process`,
    });
    const delay = Math.min(60000, 1000 * 2 ** Math.min(failures, 6));
    setTimeout(() => {
      if (!this.closing)
        void this.recoverIfDesired(channelId, item.sourceId).catch(
          (recoveryError) =>
            log.error(
              { channelId, recoveryError },
              "automatic recovery failed",
            ),
        );
    }, delay);
  }
  private async recoverIfDesired(channelId: string, sourceId: string) {
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
      select: { desiredState: true },
    });
    if (channel?.desiredState === "RUNNING")
      await this.start(channelId, sourceId);
  }
  private async health() {
    if (this.checking) return;
    this.checking = true;
    try {
      for (const [channelId, item] of this.running) {
        try {
          const playlist = join(item.outputDir, "index.m3u8");
          const info = await stat(playlist);
          const files = (await readdir(item.outputDir)).filter((file) =>
            file.endsWith(".ts"),
          );
          const age = (Date.now() - info.mtimeMs) / 1000;
          const newestSegment = files.sort().at(-1);
          const transport = newestSegment
            ? await this.transportAnalyzer.analyze(
                channelId,
                join(item.outputDir, newestSegment),
              )
            : undefined;
          const content = newestSegment
            ? await this.contentAnalyzer.analyze(
                channelId,
                join(item.outputDir, newestSegment),
                {
                  freeze: item.freezeDetection,
                  silence: item.silenceDetection,
                },
              )
            : undefined;
          const healthy =
            files.length > 0 &&
            age < Number(process.env.HLS_STALE_SECONDS || 15) &&
            (transport?.healthy ?? true) &&
            !content?.frozen &&
            !content?.silent;
          await this.prisma.streamMetric.create({
            data: {
              channelId,
              playlistAgeSeconds: age,
              segmentCount: files.length,
              continuityErrors: transport?.continuityErrors,
              hasAudio: transport?.hasAudio,
              hasVideo: transport?.hasVideo,
              frozen: content?.frozen,
              silent: content?.silent,
              healthy,
            },
          });
          if (healthy) await this.healthy(channelId, item);
          else
            await this.unhealthy(
              channelId,
              item,
              transport && !transport.healthy
                ? `MPEG-TS continuity errors (${transport.continuityErrors})`
                : content?.frozen
                  ? "Frozen video detected"
                  : content?.silent
                    ? "Audio silence detected"
                    : `Upstream signal stale (${age.toFixed(1)}s)`,
            );
        } catch {
          if (Date.now() - item.startedAt > 12000)
            await this.unhealthy(
              channelId,
              item,
              "No HLS output received from upstream",
            );
        }
      }
    } finally {
      this.checking = false;
    }
  }
  private async healthy(channelId: string, item: Running) {
    item.badSince = undefined;
    this.failures.delete(channelId);
    await this.event(channelId, ChannelStatus.ONLINE, "Fresh HLS output");
    for (const key of [
      `channel:${channelId}:signal`,
      `channel:${channelId}:process`,
    ])
      if (
        await this.prisma.alert.findFirst({
          where: { dedupeKey: key, recoveredAt: null },
        })
      )
        await this.notifier.safeSend({
          type: "CHANNEL_RECOVERED",
          severity: "INFO",
          message: `Channel ${channelId} recovered with fresh HLS output`,
          channelId,
          dedupeKey: key,
          recovery: true,
        });
    await this.maybeReturnPrimary(channelId, item);
  }
  private async unhealthy(channelId: string, item: Running, reason: string) {
    item.badSince ??= Date.now();
    await this.event(
      channelId,
      ChannelStatus.WARNING,
      reason,
      "UPSTREAM_SIGNAL_FAILURE",
    );
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
    });
    await this.notifier.safeSend({
      type: "INPUT_SIGNAL_LOSS",
      severity: "CRITICAL",
      message: `${channel?.name || channelId}: ${reason}`,
      channelId,
      dedupeKey: `channel:${channelId}:signal`,
    });
    if (
      channel?.failoverEnabled &&
      failoverDue(
        Date.now(),
        item.badSince,
        channel.failoverAfterSec,
        item.lastSwitchAt,
        channel.failoverCooldownSec,
      )
    )
      await this.switchToBackup(channelId, item, reason);
  }
  private async switchToBackup(
    channelId: string,
    item: Running,
    reason: string,
  ) {
    if (this.transitions.has(channelId)) return;
    const links = await this.prisma.channelSource.findMany({
      where: { channelId, enabled: true, source: { enabled: true } },
      orderBy: { priority: "asc" },
      include: { source: true },
    });
    for (const candidate of backupCandidates(links, item.sourcePriority)) {
      if (await this.probe(candidate.source)) {
        await this.transition(
          channelId,
          item.sourceId,
          candidate.sourceId,
          reason,
          false,
        );
        return;
      }
    }
    await this.event(
      channelId,
      ChannelStatus.ERROR,
      `${reason}; no healthy backup input`,
      "FAILOVER_EXHAUSTED",
    );
  }
  private async maybeReturnPrimary(channelId: string, item: Running) {
    if (item.sourcePriority === 0 || Date.now() < item.nextPrimaryProbeAt)
      return;
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
      include: {
        sources: {
          where: { enabled: true },
          orderBy: { priority: "asc" },
          include: { source: true },
        },
      },
    });
    if (!channel?.autoReturnPrimary) return;
    const primary = channel.sources.find(
      (link) => link.priority === 0 && link.source.enabled,
    );
    if (!primary) return;
    item.nextPrimaryProbeAt = Date.now() + 15000;
    const healthy = await this.probe(primary.source);
    if (!healthy) {
      item.primaryHealthySince = undefined;
      return;
    }
    item.primaryHealthySince ??= Date.now();
    if (
      Date.now() - item.primaryHealthySince >=
        channel.primaryRecoverySec * 1000 &&
      Date.now() - item.lastSwitchAt >= channel.failoverCooldownSec * 1000
    )
      await this.transition(
        channelId,
        item.sourceId,
        primary.sourceId,
        "Primary input stable again",
        true,
      );
  }
  private async transition(
    channelId: string,
    fromSourceId: string,
    toSourceId: string,
    reason: string,
    returning: boolean,
  ) {
    if (this.transitions.has(channelId)) return;
    this.transitions.add(channelId);
    try {
      const switchedAt = Date.now();
      await this.terminate(channelId, true);
      await this.start(channelId, toSourceId, switchedAt);
      await this.prisma.failoverEvent.create({
        data: {
          channelId,
          fromSourceId,
          toSourceId,
          reason,
          automatic: true,
          ...(returning ? { recoveredAt: new Date() } : {}),
        },
      });
      const channel = await this.prisma.channel.findUnique({
        where: { id: channelId },
      });
      await this.notifier.safeSend({
        type: returning ? "PRIMARY_RESTORED" : "AUTOMATIC_FAILOVER",
        severity: returning ? "INFO" : "WARNING",
        message: `${channel?.name || channelId}: ${returning ? "returned to primary" : "switched to backup"} (${reason})`,
        channelId,
        dedupeKey: `channel:${channelId}:failover:${toSourceId}`,
      });
    } finally {
      this.transitions.delete(channelId);
    }
  }
  private async probe(source: InputSource) {
    let resolvedSource: InputSource;
    try {
      resolvedSource = await resolveInputSource(source);
    } catch {
      return false;
    }
    return new Promise<boolean>((resolve) => {
      const seconds = Number(process.env.FAILOVER_PROBE_SECONDS || 5);
      const args = [
        "-v",
        "error",
        "-rw_timeout",
        String(seconds * 1_000_000),
        "-show_entries",
        "stream=index",
        "-of",
        "csv=p=0",
        resolvedSource.url,
      ];
      const child = spawn("ffprobe", args, {
        shell: false,
        stdio: ["ignore", "pipe", "ignore"],
        env: { PATH: process.env.PATH || "/usr/bin:/bin" },
      });
      let output = "",
        settled = false;
      let timer: NodeJS.Timeout;
      const finish = (value: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (child.exitCode === null) child.kill("SIGKILL");
        resolve(value);
      };
      child.stdout.on("data", (data) => (output += data.toString()));
      child.once("error", () => finish(false));
      child.once("exit", (code) =>
        finish(code === 0 && output.trim().length > 0),
      );
      timer = setTimeout(
        () => finish(output.trim().length > 0),
        seconds * 1000 + 1000,
      );
    });
  }
  async reconcile() {
    const workerId = process.env.WORKER_ID || "worker-1";
    const channels = await this.prisma.channel.findMany({
      where: {
        desiredState: "RUNNING",
        OR: [
          { serverId: null },
          { server: { name: workerId, drainMode: false } },
        ],
      },
    });
    for (const channel of channels)
      try {
        await this.start(channel.id);
      } catch (error) {
        log.error({ channelId: channel.id, error }, "reconcile failed");
      }
  }
  async close() {
    this.closing = true;
    if (this.healthTimer) clearInterval(this.healthTimer);
    await Promise.all(
      [...this.running.keys()].map((id) => this.terminate(id, false)),
    );
  }
}
