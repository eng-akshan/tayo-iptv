import { Controller, Get, ServiceUnavailableException } from "@nestjs/common";
import { Public } from "./auth/auth.decorators";
import { PrismaService } from "./core/prisma.service";
import { QueueService } from "./core/queue.service";
@Controller("health")
export class HealthController {
  constructor(
    private prisma: PrismaService,
    private queue: QueueService,
  ) {}
  @Public() @Get("live") live() {
    return { status: "ok", time: new Date().toISOString() };
  }
  @Public() @Get("ready") async ready() {
    try {
      await Promise.all([this.prisma.$queryRaw`SELECT 1`, this.queue.ping()]);
      return { status: "ready", database: "ok", redis: "ok" };
    } catch {
      throw new ServiceUnavailableException({ status: "not_ready" });
    }
  }
}
