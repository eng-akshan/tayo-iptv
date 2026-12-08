import { PrismaClient } from "@prisma/client";
import { hostname, cpus, totalmem, freemem } from "os";
import { readFile, statfs } from "fs/promises";
import IORedis from "ioredis";
import { Notifier } from "./notifier";

type Cpu = { idle: number; total: number };
type Net = { rx: number; tx: number };
function cpuSnapshot(): Cpu {
  let idle = 0,
    total = 0;
  for (const cpu of cpus()) {
    idle += cpu.times.idle;
    total += Object.values(cpu.times).reduce((a, b) => a + b, 0);
  }
  return { idle, total };
}
async function netSnapshot(): Promise<Net> {
  try {
    const text = await readFile("/proc/net/dev", "utf8");
    let rx = 0,
      tx = 0;
    for (const line of text.split("\n").slice(2)) {
      const [name, data] = line.split(":");
      if (!data || name.trim() === "lo") continue;
      const fields = data.trim().split(/\s+/).map(Number);
      rx += fields[0] || 0;
      tx += fields[8] || 0;
    }
    return { rx, tx };
  } catch {
    return { rx: 0, tx: 0 };
  }
}

export class ResourceMonitor {
  private timer?: NodeJS.Timeout;
  private previousCpu = cpuSnapshot();
  private previousNet: Net = { rx: 0, tx: 0 };
  private previousAt = Date.now();
  private serverId = "";
  private lastRetention = 0;
  constructor(
    private prisma: PrismaClient,
    private redis: IORedis,
    private notifier: Notifier,
    private storagePath = process.env.HLS_ROOT || "/var/lib/tayo/hls",
  ) {}
  async start() {
    const server = await this.prisma.server.upsert({
      where: { name: process.env.WORKER_ID || "worker-1" },
      update: {
        hostname: hostname(),
        status: "ONLINE",
        lastHeartbeatAt: new Date(),
      },
      create: {
        name: process.env.WORKER_ID || "worker-1",
        hostname: hostname(),
        status: "ONLINE",
        lastHeartbeatAt: new Date(),
      },
    });
    this.serverId = server.id;
    this.previousNet = await netSnapshot();
    await this.sample();
    this.timer = setInterval(
      () => void this.sample(),
      Number(process.env.RESOURCE_SAMPLE_SECONDS || 10) * 1000,
    );
  }
  private async sample() {
    const now = Date.now(),
      cpu = cpuSnapshot(),
      net = await netSnapshot(),
      seconds = Math.max(1, (now - this.previousAt) / 1000);
    const cpuDelta = cpu.total - this.previousCpu.total;
    const cpuPercent = cpuDelta
      ? 100 * (1 - (cpu.idle - this.previousCpu.idle) / cpuDelta)
      : 0;
    const memoryPercent = 100 * (1 - freemem() / totalmem());
    const fs = await statfs(this.storagePath);
    const storageFreeBytes = BigInt(fs.bavail) * BigInt(fs.bsize);
    const networkRxMbps =
      ((net.rx - this.previousNet.rx) * 8) / seconds / 1_000_000;
    const networkTxMbps =
      ((net.tx - this.previousNet.tx) * 8) / seconds / 1_000_000;
    const activeChannels = await this.prisma.channel.count({
      where: {
        serverId: this.serverId,
        status: { in: ["STARTING", "ONLINE", "WARNING"] },
      },
    });
    const data = {
      cpuPercent,
      memoryPercent,
      storageFreeBytes,
      networkRxMbps: Math.max(0, networkRxMbps),
      networkTxMbps: Math.max(0, networkTxMbps),
    };
    await this.prisma.$transaction([
      this.prisma.server.update({
        where: { id: this.serverId },
        data: {
          ...data,
          activeChannels,
          status: "ONLINE",
          lastHeartbeatAt: new Date(),
        },
      }),
      this.prisma.serverMetric.create({
        data: { serverId: this.serverId, ...data },
      }),
    ]);
    const disconnectKey = `server:${this.serverId}:DISCONNECTED`;
    if (
      await this.prisma.alert.findFirst({
        where: { dedupeKey: disconnectKey, recoveredAt: null },
      })
    )
      await this.notifier.safeSend({
        type: "SERVER_RECOVERED",
        severity: "INFO",
        message: `Streaming server ${process.env.WORKER_ID || "worker-1"} heartbeat recovered`,
        dedupeKey: disconnectKey,
        recovery: true,
      });
    await this.redis.publish(
      "tayo:events",
      JSON.stringify({
        type: "server.metric",
        serverId: this.serverId,
        ...data,
        storageFreeBytes: storageFreeBytes.toString(),
        at: new Date().toISOString(),
      }),
    );
    await this.thresholds(data);
    if (now - this.lastRetention > 86400000) {
      this.lastRetention = now;
      const cutoff = new Date(
        now - Number(process.env.METRIC_RETENTION_DAYS || 7) * 86400000,
      );
      const eventCutoff = new Date(
        now - Number(process.env.EVENT_RETENTION_DAYS || 90) * 86400000,
      );
      const auditCutoff = new Date(
        now - Number(process.env.AUDIT_RETENTION_DAYS || 365) * 86400000,
      );
      await this.prisma.$transaction([
        this.prisma.serverMetric.deleteMany({
          where: { collectedAt: { lt: cutoff } },
        }),
        this.prisma.streamMetric.deleteMany({
          where: { collectedAt: { lt: cutoff } },
        }),
        this.prisma.streamEvent.deleteMany({
          where: { createdAt: { lt: eventCutoff } },
        }),
        this.prisma.alert.deleteMany({
          where: {
            createdAt: { lt: eventCutoff },
            OR: [
              { recoveredAt: { not: null } },
              { acknowledgedAt: { not: null } },
            ],
          },
        }),
        this.prisma.auditLog.deleteMany({
          where: { createdAt: { lt: auditCutoff } },
        }),
      ]);
    }
    this.previousCpu = cpu;
    this.previousNet = net;
    this.previousAt = now;
  }
  private async thresholds(data: {
    cpuPercent: number;
    memoryPercent: number;
    storageFreeBytes: bigint;
  }) {
    await this.threshold(
      "HIGH_CPU",
      data.cpuPercent >= Number(process.env.CPU_ALERT_PERCENT || 90),
      `High CPU utilization: ${data.cpuPercent.toFixed(1)}%`,
    );
    await this.threshold(
      "HIGH_RAM",
      data.memoryPercent >= Number(process.env.RAM_ALERT_PERCENT || 90),
      `High RAM utilization: ${data.memoryPercent.toFixed(1)}%`,
    );
    const freeGb = Number(data.storageFreeBytes) / 1073741824;
    await this.threshold(
      "LOW_STORAGE",
      freeGb <= Number(process.env.STORAGE_ALERT_FREE_GB || 10),
      `Low storage: ${freeGb.toFixed(1)} GiB free`,
    );
  }
  private async threshold(type: string, active: boolean, message: string) {
    const dedupeKey = `server:${this.serverId}:${type}`;
    if (active)
      await this.notifier.safeSend({
        type,
        severity: type === "LOW_STORAGE" ? "CRITICAL" : "WARNING",
        message,
        dedupeKey,
      });
    else if (
      await this.prisma.alert.findFirst({
        where: { dedupeKey, recoveredAt: null },
      })
    )
      await this.notifier.safeSend({
        type,
        severity: "INFO",
        message: `${type.replaceAll("_", " ")} returned to normal`,
        dedupeKey,
        recovery: true,
      });
  }
  async stop() {
    if (this.timer) clearInterval(this.timer);
    if (this.serverId)
      await this.prisma.server.update({
        where: { id: this.serverId },
        data: { status: "OFFLINE" },
      });
  }
}
