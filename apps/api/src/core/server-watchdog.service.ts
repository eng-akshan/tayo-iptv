import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaService } from "./prisma.service";
import { NotificationService } from "./notification.service";
import { QueueService } from "./queue.service";

@Injectable()
export class ServerWatchdog implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  constructor(
    private prisma: PrismaService,
    private notifications: NotificationService,
    private queues: QueueService,
  ) {}
  onModuleInit() {
    this.timer = setInterval(() => void this.check(), 15000);
  }
  async check() {
    const cutoff = new Date(
      Date.now() -
        Math.max(30, Number(process.env.RESOURCE_SAMPLE_SECONDS || 10) * 3) *
          1000,
    );
    const stale = await this.prisma.server.findMany({
      where: { status: "ONLINE", lastHeartbeatAt: { lt: cutoff } },
    });
    for (const server of stale) {
      const dedupeKey = `server:${server.id}:DISCONNECTED`;
      await this.prisma.server.update({
        where: { id: server.id },
        data: { status: "OFFLINE" },
      });
      if (
        !(await this.prisma.alert.findFirst({
          where: { dedupeKey, recoveredAt: null },
        }))
      ) {
        const message = `Streaming server ${server.name} stopped reporting heartbeat`;
        await this.prisma.alert.create({
          data: {
            type: "SERVER_DISCONNECTED",
            severity: "CRITICAL",
            message,
            dedupeKey,
          },
        });
        await this.queues.connection.publish(
          "tayo:events",
          JSON.stringify({
            type: "alert",
            severity: "CRITICAL",
            message,
            at: new Date().toISOString(),
          }),
        );
        await this.notifications.send("🚨 TAYO server disconnected", message);
      }
    }
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
}
