import { Controller, Get, Header } from "@nestjs/common";
import { collectDefaultMetrics, Gauge, register } from "prom-client";
import { Public } from "./auth/auth.decorators";
import { PrismaService } from "./core/prisma.service";

collectDefaultMetrics({ prefix: "tayo_api_" });
const channelGauge = new Gauge({
  name: "tayo_channels",
  help: "Channels grouped by current status",
  labelNames: ["status"],
});
const serverCpu = new Gauge({
  name: "tayo_server_cpu_percent",
  help: "Worker CPU utilization",
  labelNames: ["server"],
});
const serverMemory = new Gauge({
  name: "tayo_server_memory_percent",
  help: "Worker memory utilization",
  labelNames: ["server"],
});
const serverStorage = new Gauge({
  name: "tayo_server_storage_free_bytes",
  help: "Worker free storage bytes",
  labelNames: ["server"],
});
const serverNetwork = new Gauge({
  name: "tayo_server_network_mbps",
  help: "Worker network throughput",
  labelNames: ["server", "direction"],
});

@Controller("metrics")
export class MetricsController {
  constructor(private prisma: PrismaService) {}
  @Public()
  @Get()
  @Header("Content-Type", register.contentType)
  async metrics() {
    const grouped = await this.prisma.channel.groupBy({
      by: ["status"],
      _count: { _all: true },
    });
    channelGauge.reset();
    grouped.forEach((row) =>
      channelGauge.set({ status: row.status.toLowerCase() }, row._count._all),
    );
    const servers = await this.prisma.server.findMany();
    serverCpu.reset();
    serverMemory.reset();
    serverStorage.reset();
    serverNetwork.reset();
    for (const server of servers) {
      if (server.cpuPercent != null)
        serverCpu.set({ server: server.name }, server.cpuPercent);
      if (server.memoryPercent != null)
        serverMemory.set({ server: server.name }, server.memoryPercent);
      if (server.storageFreeBytes != null)
        serverStorage.set(
          { server: server.name },
          Number(server.storageFreeBytes),
        );
      if (server.networkRxMbps != null)
        serverNetwork.set(
          { server: server.name, direction: "rx" },
          server.networkRxMbps,
        );
      if (server.networkTxMbps != null)
        serverNetwork.set(
          { server: server.name, direction: "tx" },
          server.networkTxMbps,
        );
    }
    return register.metrics();
  }
}
