import { Body, Controller, Get, Post, Query, Res } from "@nestjs/common";
import { RoleName, SourceProtocol } from "@prisma/client";
import { Response } from "express";
import { IsInt, IsString, Max, MaxLength, Min } from "class-validator";
import { Public, Roles } from "../auth/auth.decorators";
import { ChannelsService } from "../channels/channels.service";
import { PrismaService } from "../core/prisma.service";
import { SourcesService } from "../sources/sources.service";
import { parseM3u } from "./m3u";
import { PlaybackAuthService } from "./playback-auth.service";

class ImportM3uDto {
  @IsString() @MaxLength(2_000_000) content!: string;
  @IsInt() @Min(1) @Max(99999) startingNumber!: number;
}
function protocol(url: string) {
  const scheme = new URL(url).protocol;
  const map: Record<string, SourceProtocol> = {
    "udp:": "UDP",
    "rtp:": "RTP",
    "srt:": "SRT",
    "rtsp:": "RTSP",
    "rtmp:": "RTMP",
    "http:": "HTTP",
    "https:": "HTTPS",
  };
  return map[scheme] || "MPEG_TS";
}
function m3u(channels: any[], base: string, token?: string) {
  const suffix = token ? `?token=${encodeURIComponent(token)}` : "";
  return (
    [
      "#EXTM3U",
      ...channels.flatMap((channel) => [
        `#EXTINF:-1 tvg-id="${channel.epgId || channel.id}" tvg-logo="${channel.logoUrl || ""}" group-title="${channel.category?.name || "Live"}",${channel.name}`,
        `${base}/hls/${channel.id}/index.m3u8${suffix}`,
      ]),
    ].join("\n") + "\n"
  );
}

@Controller()
export class PlaylistsController {
  constructor(
    private prisma: PrismaService,
    private playback: PlaybackAuthService,
    private sources: SourcesService,
    private channels: ChannelsService,
  ) {}
  @Public() @Get("playlist.m3u") async customer(
    @Query("token") token: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const identity = await this.playback.validate(token);
    const channels = await this.prisma.channel.findMany({
      where: { id: { in: identity.channelIds } },
      include: { category: true },
      orderBy: { number: "asc" },
    });
    res.type("application/x-mpegURL");
    res.setHeader("Content-Disposition", 'inline; filename="tayo.m3u"');
    return m3u(
      channels,
      process.env.PUBLIC_BASE_URL || "http://localhost:8080",
      token,
    );
  }
  @Get("playlists/admin.m3u") async admin(
    @Res({ passthrough: true }) res: Response,
  ) {
    const channels = await this.prisma.channel.findMany({
      include: { category: true },
      orderBy: { number: "asc" },
    });
    res.type("application/x-mpegURL");
    return m3u(
      channels,
      process.env.PUBLIC_BASE_URL || "http://localhost:8080",
    );
  }
  @Roles(RoleName.OPERATOR) @Post("playlists/import") async import(
    @Body() dto: ImportM3uDto,
  ) {
    const entries = parseM3u(dto.content);
    if (!entries.length)
      return { imported: 0, errors: ["No valid EXTINF entries found"] };
    const profile = await this.prisma.streamProfile.findFirst({
      orderBy: { createdAt: "asc" },
    });
    if (!profile) throw new Error("Create a stream profile before importing");
    const errors: string[] = [];
    let imported = 0;
    for (const [index, entry] of entries.entries()) {
      try {
        const number = dto.startingNumber + index;
        const source = await this.sources.create({
          name: `${entry.name} input ${number}`,
          url: entry.url,
          protocol: protocol(entry.url),
        });
        await this.channels.create({
          name: entry.name,
          number,
          logoUrl: entry.logoUrl,
          profileId: profile.id,
          sourceIds: [source.id],
          outputProtocol: "HLS",
        });
        if (entry.tvgId)
          await this.prisma.channel.update({
            where: { number },
            data: { epgId: entry.tvgId },
          });
        imported++;
      } catch (error) {
        errors.push(
          `${entry.name}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
    return { imported, errors };
  }
}
