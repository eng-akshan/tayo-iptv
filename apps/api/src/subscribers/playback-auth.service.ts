import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { createHash, randomBytes, randomInt, randomUUID } from "crypto";
import argon2 from "argon2";
import { PrismaService } from "../core/prisma.service";
import { QueueService } from "../core/queue.service";

export interface PlaybackIdentity {
  customerId: string;
  deviceId?: string;
  credentialId: string;
  maxConnections: number;
  channelIds: string[];
  vodItemIds: string[];
}
export function generateActivationCode() {
  return randomInt(10_000_000, 100_000_000).toString();
}
@Injectable()
export class PlaybackAuthService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private queues: QueueService,
  ) {}
  hash(value: string) {
    return createHash("sha256").update(value).digest("hex");
  }
  private async entitlement(customerId: string, channelId?: string) {
    const now = new Date();
    const subscriptions = await this.prisma.subscription.findMany({
      where: {
        customerId,
        status: "ACTIVE",
        suspendedAt: null,
        startsAt: { lte: now },
        expiresAt: { gt: now },
        package: {
          enabled: true,
          ...(channelId ? { channels: { some: { channelId } } } : {}),
        },
      },
      include: { package: { include: { channels: true, vodItems: true } } },
    });
    if (!subscriptions.length)
      throw new ForbiddenException("No active subscription for this channel");
    const channelIds = [
      ...new Set(
        subscriptions.flatMap((item) =>
          item.package.channels.map((link) => link.channelId),
        ),
      ),
    ];
    const maxConnections = Math.max(
      ...subscriptions.map(
        (item) => item.maxConnectionsOverride || item.package.maxConnections,
      ),
    );
    const vodItemIds = [
      ...new Set(
        subscriptions.flatMap((item) =>
          item.package.vodItems.map((link) => link.vodItemId),
        ),
      ),
    ];
    return { subscriptions, channelIds, vodItemIds, maxConnections };
  }
  private async issue(
    customerId: string,
    deviceId: string | undefined,
    label: string,
  ) {
    const entitlement = await this.entitlement(customerId);
    const credentialId = randomUUID();
    const hours = Number(process.env.PLAYBACK_TOKEN_TTL_HOURS || 12);
    const token = await this.jwt.signAsync(
      { sub: customerId, deviceId, jti: credentialId, type: "playback" },
      { secret: process.env.PLAYBACK_TOKEN_SECRET, expiresIn: `${hours}h` },
    );
    await this.prisma.playbackCredential.create({
      data: {
        id: credentialId,
        customerId,
        tokenHash: this.hash(token),
        label,
        expiresAt: new Date(Date.now() + hours * 3600000),
      },
    });
    const base = process.env.PUBLIC_BASE_URL || "http://localhost:8080";
    const channels = await this.prisma.channel.findMany({
      where: { id: { in: entitlement.channelIds } },
      orderBy: { number: "asc" },
      select: { id: true, number: true, name: true },
    });
    const suffix = `?token=${encodeURIComponent(token)}`;
    return {
      playbackToken: token,
      expiresIn: hours * 3600,
      playlistUrl: `${base}/api/v1/playlist.m3u${suffix}`,
      epgUrl: `${base}/api/v1/epg/xmltv${suffix}`,
      channels: entitlement.channelIds.length,
      channelUrls: channels.map((channel) => ({
        ...channel,
        url: `${base}/hls/${channel.id}/index.m3u8${suffix}`,
      })),
      vodItems: entitlement.vodItemIds.length,
    };
  }
  async issueForOperator(customerId: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      select: { id: true, enabled: true },
    });
    if (!customer?.enabled) throw new NotFoundException("Customer not found");
    return this.issue(customer.id, undefined, "Operator generated access");
  }
  async customerLogin(
    username: string,
    password: string,
    deviceName = "TAYO Player",
    deviceType = "WEB",
  ) {
    const customer = await this.prisma.customer.findUnique({
      where: { username: username.toLowerCase() },
    });
    if (
      !customer?.enabled ||
      !customer.passwordHash ||
      !(await argon2.verify(customer.passwordHash, password))
    )
      throw new UnauthorizedException("Invalid credentials");
    await this.prisma.customer.update({
      where: { id: customer.id },
      data: { lastLoginAt: new Date() },
    });
    const active = await this.prisma.customer.findUnique({
      where: { id: customer.id },
      include: {
        subscriptions: {
          where: {
            status: "ACTIVE",
            suspendedAt: null,
            startsAt: { lte: new Date() },
            expiresAt: { gt: new Date() },
          },
          include: { package: true },
        },
        devices: {
          where: {
            revokedAt: null,
            OR: [
              { activatedAt: { not: null } },
              { activationExpiresAt: { gt: new Date() } },
            ],
          },
        },
      },
    });
    const deviceLimit = Math.max(
      0,
      ...(active?.subscriptions || []).map(
        (item) => item.deviceLimitOverride || item.package.deviceLimit,
      ),
    );
    if (!active?.subscriptions.length)
      throw new ForbiddenException("No active subscription");
    if ((active?.devices.length || 0) >= deviceLimit)
      throw new ForbiddenException(
        `Device limit reached (${deviceLimit}). Ask your provider to revoke an old device.`,
      );
    const raw = randomBytes(40).toString("base64url");
    const device = await this.prisma.device.create({
      data: {
        customerId: customer.id,
        name: deviceName,
        type: deviceType,
        tokenHash: this.hash(raw),
        activatedAt: new Date(),
        lastSeenAt: new Date(),
      },
    });
    try {
      const access = await this.issue(
        customer.id,
        device.id,
        `${device.type}: ${device.name}`,
      );
      return { ...access, deviceToken: raw };
    } catch (error) {
      await this.prisma.device.delete({ where: { id: device.id } }).catch(() => undefined);
      throw error;
    }
  }
  async createActivation(customerId: string, name: string, type: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      include: {
        subscriptions: {
          where: {
            status: "ACTIVE",
            suspendedAt: null,
            expiresAt: { gt: new Date() },
          },
          include: { package: true },
        },
        devices: {
          where: {
            revokedAt: null,
            OR: [
              { activatedAt: { not: null } },
              { activationExpiresAt: { gt: new Date() } },
            ],
          },
        },
      },
    });
    if (!customer?.enabled) throw new NotFoundException("Customer not found");
    const limit = Math.max(
      0,
      ...customer.subscriptions.map(
        (item) => item.deviceLimitOverride || item.package.deviceLimit,
      ),
    );
    if (customer.devices.length >= limit)
      throw new ForbiddenException(`Device limit reached (${limit})`);
    const code = generateActivationCode();
    const activationCodeHash = this.hash(code);
    const device = await this.prisma.device.create({
      data: {
        customerId,
        name,
        type,
        activationCodeHash,
        activationExpiresAt: new Date(Date.now() + 15 * 60000),
      },
    });
    return { deviceId: device.id, activationCode: code, expiresIn: 900 };
  }
  async activateDevice(code: string) {
    const activationCodeHash = this.hash(code);
    const device = await this.prisma.device.findUnique({
      where: { activationCodeHash },
      include: { customer: true },
    });
    if (
      !device ||
      device.revokedAt ||
      device.activatedAt ||
      !device.activationExpiresAt ||
      device.activationExpiresAt < new Date() ||
      !device.customer.enabled
    )
      throw new BadRequestException("Invalid or expired activation code");
    const raw = randomBytes(40).toString("base64url");
    await this.prisma.device.update({
      where: { id: device.id },
      data: {
        tokenHash: this.hash(raw),
        activationCodeHash: null,
        activationExpiresAt: null,
        activatedAt: new Date(),
        lastSeenAt: new Date(),
      },
    });
    return { deviceToken: raw, deviceId: device.id };
  }
  async deviceLogin(raw: string) {
    const device = await this.prisma.device.findUnique({
      where: { tokenHash: this.hash(raw) },
      include: { customer: true },
    });
    if (!device || device.revokedAt || !device.customer.enabled)
      throw new UnauthorizedException("Invalid device token");
    await this.prisma.device.update({
      where: { id: device.id },
      data: { lastSeenAt: new Date() },
    });
    return this.issue(
      device.customerId,
      device.id,
      `${device.type}: ${device.name}`,
    );
  }
  async forgetDevice(raw: string) {
    const tokenHash = this.hash(raw);
    const device = await this.prisma.device.findUnique({ where: { tokenHash } });
    if (!device) return { ok: true };
    await this.prisma.device.update({
      where: { id: device.id },
      data: { tokenHash: null, revokedAt: new Date() },
    });
    return { ok: true };
  }
  devices(customerId: string) {
    return this.prisma.device.findMany({
      where: { customerId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        type: true,
        activatedAt: true,
        lastSeenAt: true,
        revokedAt: true,
        createdAt: true,
      },
    });
  }
  async revokeDevice(id: string) {
    const device = await this.prisma.device.update({
      where: { id },
      data: { revokedAt: new Date(), tokenHash: null },
    });
    await this.prisma.playbackCredential.updateMany({
      where: { customerId: device.customerId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { ok: true };
  }
  async validate(raw: string, channelId?: string): Promise<PlaybackIdentity> {
    let claims: any;
    try {
      claims = await this.jwt.verifyAsync(raw, {
        secret: process.env.PLAYBACK_TOKEN_SECRET,
      });
    } catch {
      throw new UnauthorizedException("Invalid or expired playback token");
    }
    if (claims.type !== "playback" || !claims.sub || !claims.jti)
      throw new UnauthorizedException("Invalid playback token");
    const tokenHash = this.hash(raw),
      cacheKey = `tayo:playback-auth:${tokenHash}`;
    const cached = await this.queues.connection.get(cacheKey);
    if (cached) {
      const identity = JSON.parse(cached) as PlaybackIdentity;
      if (!channelId || identity.channelIds.includes(channelId))
        return identity;
      throw new ForbiddenException("No active subscription for this channel");
    }
    const credential = await this.prisma.playbackCredential.findFirst({
      where: {
        id: claims.jti,
        customerId: claims.sub,
        tokenHash,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      include: { customer: true },
    });
    if (!credential?.customer.enabled)
      throw new UnauthorizedException("Playback credential revoked");
    if (claims.deviceId) {
      const device = await this.prisma.device.findFirst({
        where: { id: claims.deviceId, customerId: claims.sub, revokedAt: null },
      });
      if (!device) throw new UnauthorizedException("Device revoked");
    }
    const entitlement = await this.entitlement(claims.sub, channelId);
    const identity = {
      customerId: claims.sub,
      deviceId: claims.deviceId,
      credentialId: credential.id,
      maxConnections: entitlement.maxConnections,
      channelIds: entitlement.channelIds,
      vodItemIds: entitlement.vodItemIds,
    };
    await this.queues.connection.set(
      cacheKey,
      JSON.stringify(identity),
      "EX",
      15,
    );
    if (
      await this.queues.connection.set(
        `tayo:playback-touch:${credential.id}`,
        "1",
        "EX",
        60,
        "NX",
      )
    )
      await this.prisma.playbackCredential.update({
        where: { id: credential.id },
        data: { lastUsedAt: new Date() },
      });
    return identity;
  }
}
