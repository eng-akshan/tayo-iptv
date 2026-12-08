import { Body, Controller, Get, Post, Query, Res } from "@nestjs/common";
import { RoleName } from "@prisma/client";
import { Response } from "express";
import { XMLParser } from "fast-xml-parser";
import { IsString, MaxLength, MinLength } from "class-validator";
import { Public, Roles } from "../auth/auth.decorators";
import { PrismaService } from "../core/prisma.service";
import { PlaybackAuthService } from "./playback-auth.service";
import { parseXmltvTime, xmlEscape } from "./xmltv";

class EpgImportDto {
  @IsString() @MinLength(1) @MaxLength(10_000_000) xml!: string;
  @IsString() @MinLength(1) sourceName!: string;
}
const array = <T>(value: T | T[] | undefined): T[] =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];
const text = (value: any) =>
  typeof value === "string" ? value : String(value?.["#text"] ?? value ?? "");

@Controller("epg")
export class EpgController {
  constructor(
    private prisma: PrismaService,
    private playback: PlaybackAuthService,
  ) {}
  @Roles(RoleName.OPERATOR) @Post("import") async importXml(
    @Body() dto: EpgImportDto,
  ) {
    const record = await this.prisma.epgImport.create({
      data: { sourceName: dto.sourceName, status: "RUNNING" },
    });
    try {
      const parser = new XMLParser({
        ignoreAttributes: false,
        attributeNamePrefix: "@_",
        processEntities: false,
        trimValues: true,
      });
      const document = parser.parse(dto.xml);
      const programs = array<any>(document?.tv?.programme);
      const channels = await this.prisma.channel.findMany({
        where: { epgId: { not: null } },
        select: { id: true, epgId: true },
      });
      const mapping = new Map(
        channels.map((channel) => [channel.epgId!, channel.id]),
      );
      let saved = 0;
      for (let offset = 0; offset < programs.length; offset += 250) {
        const operations = [];
        for (const program of programs.slice(offset, offset + 250)) {
          const channelId = mapping.get(program["@_channel"]);
          if (!channelId) continue;
          try {
            const startsAt = parseXmltvTime(program["@_start"]),
              endsAt = parseXmltvTime(program["@_stop"]);
            if (endsAt <= startsAt) continue;
            operations.push(
              this.prisma.epgProgram.upsert({
                where: { channelId_startsAt: { channelId, startsAt } },
                update: {
                  title: text(program.title),
                  description: text(program.desc),
                  endsAt,
                },
                create: {
                  channelId,
                  title: text(program.title),
                  description: text(program.desc) || undefined,
                  startsAt,
                  endsAt,
                },
              }),
            );
          } catch {
            continue;
          }
        }
        if (operations.length) {
          await this.prisma.$transaction(operations);
          saved += operations.length;
        }
      }
      await this.prisma.epgImport.update({
        where: { id: record.id },
        data: {
          status: "COMPLETED",
          programsRead: programs.length,
          programsSaved: saved,
          completedAt: new Date(),
        },
      });
      return { programsRead: programs.length, programsSaved: saved };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.prisma.epgImport.update({
        where: { id: record.id },
        data: { status: "FAILED", error: message, completedAt: new Date() },
      });
      throw error;
    }
  }
  @Public() @Get("xmltv") async exportXml(
    @Query("token") token: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const identity = await this.playback.validate(token);
    const channels = await this.prisma.channel.findMany({
      where: { id: { in: identity.channelIds } },
      include: {
        epgPrograms: {
          where: {
            endsAt: { gt: new Date() },
            startsAt: { lt: new Date(Date.now() + 7 * 86400000) },
          },
          orderBy: { startsAt: "asc" },
        },
      },
      orderBy: { number: "asc" },
    });
    const time = (date: Date) =>
      date.toISOString().replace(/[-:T]/g, "").slice(0, 14) + " +0000";
    const body = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<tv generator-info-name="TAYO IPTV">',
      ...channels.flatMap((channel) => {
        const epgId = channel.epgId || channel.id;
        return [
          `<channel id="${xmlEscape(epgId)}"><display-name>${xmlEscape(channel.name)}</display-name></channel>`,
          ...channel.epgPrograms.map(
            (program) =>
              `<programme start="${time(program.startsAt)}" stop="${time(program.endsAt)}" channel="${xmlEscape(epgId)}"><title>${xmlEscape(program.title)}</title>${program.description ? `<desc>${xmlEscape(program.description)}</desc>` : ""}</programme>`,
          ),
        ];
      }),
      "</tv>",
    ].join("\n");
    res.type("application/xml");
    return body;
  }
  @Get("now-next") nowNext() {
    const now = new Date();
    return this.prisma.channel.findMany({
      select: {
        id: true,
        number: true,
        name: true,
        epgPrograms: {
          where: { endsAt: { gt: now } },
          orderBy: { startsAt: "asc" },
          take: 2,
        },
      },
    });
  }
}
