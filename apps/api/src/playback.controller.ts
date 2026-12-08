import {
  Controller,
  ForbiddenException,
  Get,
  Headers,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { SkipThrottle } from "@nestjs/throttler";
import { createHash } from "crypto";
import { Public } from "./auth/auth.decorators";
import { PrismaService } from "./core/prisma.service";
import { QueueService } from "./core/queue.service";
import { PlaybackAuthService } from "./subscribers/playback-auth.service";

@Controller("playback")
export class PlaybackController {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private playback: PlaybackAuthService,
    private queues: QueueService,
  ) {}
  @Public()
  @SkipThrottle()
  @Get("authorize")
  async authorize(
    @Headers("x-original-uri") uri = "",
    @Headers("authorization") authorization = "",
    @Headers("x-real-ip") ip = "unknown",
    @Headers("user-agent") userAgent = "unknown",
  ) {
    const parsed = new URL(uri, "http://tayo.internal");
    const liveId = parsed.pathname.match(/^\/hls\/([0-9a-f-]{36})\//i)?.[1];
    const vodId = parsed.pathname.match(/^\/vod\/([0-9a-f-]{36})\//i)?.[1];
    const recordingId = parsed.pathname.match(
      /^\/catchup\/([0-9a-f-]{36})\//i,
    )?.[1];
    if (!liveId && !vodId && !recordingId) throw new NotFoundException();
    const bearer = authorization.match(/^Bearer (.+)$/i)?.[1];
    if (bearer) {
      try {
        const claims = await this.jwt.verifyAsync(bearer, {
          secret: process.env.JWT_ACCESS_SECRET,
        });
        if (claims.type === "access") {
          const exists = liveId
            ? await this.prisma.channel.findUnique({
                where: { id: liveId },
                select: { id: true },
              })
            : vodId
              ? await this.prisma.vodItem.findUnique({
                  where: { id: vodId },
                  select: { id: true },
                })
              : await this.prisma.recording.findUnique({
                  where: { id: recordingId! },
                  select: { id: true },
                });
          if (!exists) throw new NotFoundException();
          return { authorized: true, mode: "admin" };
        }
      } catch (error) {
        if (error instanceof NotFoundException) throw error;
      }
    }
    const token = parsed.searchParams.get("token");
    if (!token) throw new UnauthorizedException("Playback token required");
    const identity = await this.playback.validate(token, liveId);
    let sessionChannelId = liveId;
    if (vodId && !identity.vodItemIds.includes(vodId))
      throw new ForbiddenException(
        "VOD item is not included in the active subscription",
      );
    if (recordingId) {
      const recording = await this.prisma.recording.findFirst({
        where: {
          id: recordingId,
          status: "READY",
          OR: [
            { retentionExpiresAt: null },
            { retentionExpiresAt: { gt: new Date() } },
          ],
        },
        select: { channelId: true },
      });
      if (!recording || !identity.channelIds.includes(recording.channelId))
        throw new ForbiddenException(
          "Catch-up recording is not available for this subscription",
        );
      sessionChannelId = recording.channelId;
    }
    const fingerprint =
      identity.deviceId ||
      createHash("sha256").update(`${ip}:${userAgent}`).digest("hex");
    const sessionKey = createHash("sha256")
      .update(`${identity.customerId}:${fingerprint}`)
      .digest("hex");
    const key = `tayo:playback:${identity.customerId}`;
    const now = Date.now(),
      expires = now + 45000;
    await this.queues.connection.zremrangebyscore(key, 0, now);
    const exists = await this.queues.connection.zscore(key, sessionKey);
    const active = await this.queues.connection.zcard(key);
    if (!exists && active >= identity.maxConnections)
      throw new ForbiddenException(
        `Concurrent connection limit reached (${identity.maxConnections})`,
      );
    await this.queues.connection.zadd(key, expires, sessionKey);
    await this.queues.connection.expire(key, 90);
    if (
      sessionChannelId &&
      (await this.queues.connection.set(
        `tayo:session-touch:${sessionKey}`,
        "1",
        "EX",
        10,
        "NX",
      ))
    )
      await this.prisma.playbackSession.upsert({
        where: { sessionKey },
        update: {
          channelId: sessionChannelId,
          ipAddress: ip,
          deviceId: identity.deviceId,
          endedAt: null,
        },
        create: {
          sessionKey,
          customerId: identity.customerId,
          deviceId: identity.deviceId,
          channelId: sessionChannelId,
          ipAddress: ip,
        },
      });
    return { authorized: true, mode: "subscriber" };
  }
}
