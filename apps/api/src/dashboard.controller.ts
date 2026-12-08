import { Controller, Get } from "@nestjs/common";
import { PrismaService } from "./core/prisma.service";
@Controller("dashboard")
export class DashboardController {
  constructor(private prisma: PrismaService) {}
  @Get("summary") async summary() {
    const [
      total,
      online,
      warning,
      offline,
      recentAlerts,
      servers,
      customers,
      activeSubscriptions,
      devices,
    ] = await Promise.all([
      this.prisma.channel.count(),
      this.prisma.channel.count({ where: { status: "ONLINE" } }),
      this.prisma.channel.count({ where: { status: "WARNING" } }),
      this.prisma.channel.count({
        where: { status: { in: ["OFFLINE", "ERROR"] } },
      }),
      this.prisma.alert.findMany({
        where: { recoveredAt: null },
        take: 10,
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.server.findMany({ orderBy: { name: "asc" } }),
      this.prisma.customer.count({ where: { enabled: true } }),
      this.prisma.subscription.count({
        where: {
          status: "ACTIVE",
          suspendedAt: null,
          startsAt: { lte: new Date() },
          expiresAt: { gt: new Date() },
        },
      }),
      this.prisma.device.count({
        where: { revokedAt: null, activatedAt: { not: null } },
      }),
    ]);
    const mem = process.memoryUsage();
    return {
      channels: { total, online, warning, offline },
      activeViewers: await this.prisma.playbackSession.count({
        where: {
          endedAt: null,
          updatedAt: { gt: new Date(Date.now() - 60000) },
        },
      }),
      subscribers: { customers, activeSubscriptions, devices },
      memory: { rssBytes: mem.rss, heapUsedBytes: mem.heapUsed },
      uptimeSeconds: process.uptime(),
      recentAlerts,
      servers: servers.map((server) => ({
        ...server,
        storageFreeBytes: server.storageFreeBytes?.toString(),
      })),
    };
  }
}
