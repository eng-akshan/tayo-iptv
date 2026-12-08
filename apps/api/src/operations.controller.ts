import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Req,
} from "@nestjs/common";
import { RoleName } from "@prisma/client";
import { Roles } from "./auth/auth.decorators";
import { PrismaService } from "./core/prisma.service";
import { QueueService } from "./core/queue.service";
import { Public } from "./auth/auth.decorators";
import { createHash, randomBytes } from "crypto";
import {
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
} from "class-validator";
class ServerDto {
  @IsString() @MinLength(2) name!: string;
  @IsString() hostname!: string;
  @IsIn(["WORKER", "ORIGIN", "EDGE"]) role!: string;
  @IsOptional() @IsString() region?: string;
  @IsOptional() @IsString() publicBaseUrl?: string;
  @IsOptional() @IsString() edgeOriginUrl?: string;
}
class HeartbeatDto {
  @IsNumber() cpuPercent!: number;
  @IsNumber() memoryPercent!: number;
  @IsString() storageFreeBytes!: string;
  @IsNumber() networkRxMbps!: number;
  @IsNumber() networkTxMbps!: number;
  @IsNumber() activeChannels!: number;
}
class DrainDto {
  @IsBoolean() drainMode!: boolean;
}
class AssignDto {
  @IsUUID() serverId!: string;
}

@Controller()
export class OperationsController {
  constructor(
    private prisma: PrismaService,
    private queues: QueueService,
  ) {}
  @Get("servers") async servers() {
    const rows = await this.prisma.server.findMany({
      orderBy: { name: "asc" },
      include: { metrics: { take: 60, orderBy: { collectedAt: "desc" } } },
    });
    return rows.map((server) => {
      const { sharedSecretHash: _, ...safe } = server;
      return {
        ...safe,
        storageFreeBytes: safe.storageFreeBytes?.toString(),
        metrics: safe.metrics.map((metric) => ({
          ...metric,
          id: metric.id.toString(),
          storageFreeBytes: metric.storageFreeBytes.toString(),
        })),
      };
    });
  }
  @Roles(RoleName.ADMIN) @Post("servers") async register(
    @Body() dto: ServerDto,
  ) {
    const secret = randomBytes(40).toString("base64url");
    const server = await this.prisma.server.create({
      data: {
        ...dto,
        sharedSecretHash: createHash("sha256").update(secret).digest("hex"),
      },
    });
    return { serverId: server.id, serverToken: secret };
  }
  @Public() @Post("servers/:id/heartbeat") async heartbeat(
    @Param("id") id: string,
    @Headers("x-server-token") token: string,
    @Body() dto: HeartbeatDto,
  ) {
    const server = await this.prisma.server.findUnique({ where: { id } });
    if (
      !server?.sharedSecretHash ||
      createHash("sha256")
        .update(token || "")
        .digest("hex") !== server.sharedSecretHash
    )
      throw new ForbiddenException("Invalid server token");
    const data = {
      ...dto,
      storageFreeBytes: BigInt(dto.storageFreeBytes),
      status: "ONLINE",
      lastHeartbeatAt: new Date(),
    };
    await this.prisma.$transaction([
      this.prisma.server.update({ where: { id }, data }),
      this.prisma.serverMetric.create({
        data: {
          serverId: id,
          cpuPercent: dto.cpuPercent,
          memoryPercent: dto.memoryPercent,
          storageFreeBytes: BigInt(dto.storageFreeBytes),
          networkRxMbps: dto.networkRxMbps,
          networkTxMbps: dto.networkTxMbps,
        },
      }),
    ]);
    return { ok: true };
  }
  @Roles(RoleName.ADMIN) @Patch("servers/:id/drain") drain(
    @Param("id") id: string,
    @Body() dto: DrainDto,
  ) {
    return this.prisma.server.update({
      where: { id },
      data: { drainMode: dto.drainMode },
    });
  }
  @Roles(RoleName.OPERATOR) @Patch("channels/:id/assign") assign(
    @Param("id") id: string,
    @Body() dto: AssignDto,
  ) {
    return this.prisma.channel.update({
      where: { id },
      data: { serverId: dto.serverId },
    });
  }
  @Get("alerts") alerts() {
    return this.prisma.alert.findMany({
      take: 100,
      orderBy: { createdAt: "desc" },
      include: { channel: { select: { name: true, number: true } } },
    });
  }
  @Roles(RoleName.OPERATOR) @Post("alerts/:id/acknowledge") acknowledge(
    @Param("id") id: string,
  ) {
    return this.prisma.alert.update({
      where: { id },
      data: { acknowledgedAt: new Date() },
    });
  }
  @Roles(RoleName.ADMIN) @Get("backups") backups() {
    return this.prisma.backupJob.findMany({
      take: 100,
      orderBy: { startedAt: "desc" },
    });
  }
  @Roles(RoleName.ADMIN) @Post("backups") async backup(@Req() req: any) {
    const job = await this.queues.enqueueBackup(req.user.sub);
    return { accepted: true, jobId: job.id };
  }
}
