import { Injectable, NotFoundException } from "@nestjs/common";
import { SourceProtocol } from "@prisma/client";
import { PrismaService } from "../core/prisma.service";
import { validateSourceUrl } from "./source-security";

export interface SourceInput {
  name: string;
  url: string;
  protocol: SourceProtocol;
  networkInterface?: string;
  connectionTimeoutMs?: number;
  retryIntervalMs?: number;
  enabled?: boolean;
}
@Injectable()
export class SourcesService {
  constructor(private prisma: PrismaService) {}
  list() {
    return this.prisma.inputSource.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        url: true,
        protocol: true,
        networkInterface: true,
        connectionTimeoutMs: true,
        retryIntervalMs: true,
        enabled: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }
  async create(dto: SourceInput) {
    return this.prisma.inputSource.create({
      data: { ...dto, url: await validateSourceUrl(dto.url, dto.protocol) },
    });
  }
  async update(id: string, dto: Partial<SourceInput>) {
    const current = await this.prisma.inputSource.findUnique({ where: { id } });
    if (!current) throw new NotFoundException();
    const protocol = dto.protocol || current.protocol;
    const url =
      dto.url !== undefined || dto.protocol !== undefined
        ? await validateSourceUrl(dto.url || current.url, protocol)
        : undefined;
    return this.prisma.inputSource.update({
      where: { id },
      data: { ...dto, url },
    });
  }
  remove(id: string) {
    return this.prisma.inputSource.delete({ where: { id } });
  }
}
