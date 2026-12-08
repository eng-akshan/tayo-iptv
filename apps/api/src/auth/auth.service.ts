import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import argon2 from "argon2";
import { createHash, randomBytes } from "crypto";
import { PrismaService } from "../core/prisma.service";
import { NotificationService } from "../core/notification.service";
import {
  decryptTotpSecret,
  encryptTotpSecret,
  generateTotpSecret,
  verifyTotp,
} from "./totp";

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private notifications: NotificationService,
  ) {}
  private hash(value: string) {
    return createHash("sha256").update(value).digest("hex");
  }
  async login(
    email: string,
    password: string,
    mfaCode?: string,
    ipAddress?: string,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      include: { roles: { include: { role: true } } },
    });
    if (!user?.enabled || !(await argon2.verify(user.passwordHash, password))) {
      await this.failedLogin(email, ipAddress);
      throw new UnauthorizedException("Invalid credentials");
    }
    if (user.mfaSecret) {
      if (!mfaCode) throw new UnauthorizedException("MFA code required");
      let valid = false;
      try {
        valid = verifyTotp(decryptTotpSecret(user.mfaSecret), mfaCode);
      } catch {
        throw new ServiceUnavailableException(
          "MFA configuration is unavailable",
        );
      }
      if (!valid) {
        await this.failedLogin(email, ipAddress);
        throw new UnauthorizedException("Invalid MFA code");
      }
    }
    if (ipAddress)
      await this.prisma.alert.updateMany({
        where: {
          dedupeKey: `security:login:${this.hash(ipAddress)}`,
          recoveredAt: null,
        },
        data: { recoveredAt: new Date() },
      });
    return this.issue(
      user.id,
      user.email,
      user.roles.map((r) => r.role.name),
    );
  }
  private async failedLogin(email: string, ipAddress?: string) {
    const ip = ipAddress || "unknown";
    await this.prisma.auditLog.create({
      data: {
        action: "LOGIN_FAILED",
        entityType: "auth",
        ipAddress: ip,
        details: { emailHash: this.hash(email.toLowerCase()) },
      },
    });
    const recent = await this.prisma.auditLog.count({
      where: {
        action: "LOGIN_FAILED",
        ipAddress: ip,
        createdAt: { gt: new Date(Date.now() - 15 * 60_000) },
      },
    });
    if (recent < 5) return;
    const dedupeKey = `security:login:${this.hash(ip)}`;
    if (
      await this.prisma.alert.findFirst({
        where: { dedupeKey, recoveredAt: null },
      })
    )
      return;
    const message = `Suspicious login activity: ${recent} failed attempts from ${ip} in 15 minutes`;
    await this.prisma.alert.create({
      data: {
        type: "SUSPICIOUS_LOGIN",
        severity: "WARNING",
        message,
        dedupeKey,
      },
    });
    await this.notifications.send("⚠️ TAYO suspicious login", message);
  }
  private async issue(id: string, email: string, roles: any[]) {
    const accessToken = await this.jwt.signAsync(
      { sub: id, email, roles, type: "access" },
      {
        secret: process.env.JWT_ACCESS_SECRET,
        expiresIn: (process.env.ACCESS_TOKEN_TTL || "15m") as any,
      },
    );
    const raw = randomBytes(48).toString("base64url");
    const days = Number(process.env.REFRESH_TOKEN_TTL_DAYS || 7);
    await this.prisma.refreshToken.create({
      data: {
        userId: id,
        tokenHash: this.hash(raw),
        expiresAt: new Date(Date.now() + days * 86400000),
      },
    });
    return {
      accessToken,
      refreshToken: raw,
      expiresIn: 900,
      user: { id, email, roles },
    };
  }
  async refresh(raw: string) {
    const token = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: this.hash(raw) },
      include: { user: { include: { roles: { include: { role: true } } } } },
    });
    if (
      !token ||
      token.revokedAt ||
      token.expiresAt < new Date() ||
      !token.user.enabled
    )
      throw new UnauthorizedException("Invalid refresh token");
    await this.prisma.refreshToken.update({
      where: { id: token.id },
      data: { revokedAt: new Date() },
    });
    return this.issue(
      token.user.id,
      token.user.email,
      token.user.roles.map((r) => r.role.name),
    );
  }
  async logout(raw: string) {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: this.hash(raw), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !(await argon2.verify(user.passwordHash, currentPassword)))
      throw new UnauthorizedException("Current password is incorrect");
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash: await argon2.hash(newPassword) },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    return { ok: true };
  }
  async beginMfa(userId: string, currentPassword: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !(await argon2.verify(user.passwordHash, currentPassword)))
      throw new UnauthorizedException("Current password is incorrect");
    if (user.mfaSecret) throw new BadRequestException("MFA is already enabled");
    try {
      const secret = generateTotpSecret();
      await this.prisma.user.update({
        where: { id: userId },
        data: { mfaPendingSecret: encryptTotpSecret(secret) },
      });
      const issuer = "TAYO IPTV HEADEND";
      const label = `${issuer}:${user.email}`;
      return {
        secret,
        otpauthUri: `otpauth://totp/${encodeURIComponent(label)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`,
      };
    } catch (error) {
      throw new ServiceUnavailableException(
        error instanceof Error ? error.message : "MFA setup failed",
      );
    }
  }
  async confirmMfa(userId: string, code: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user?.mfaPendingSecret)
      throw new BadRequestException("No pending MFA enrollment");
    let secret: string;
    try {
      secret = decryptTotpSecret(user.mfaPendingSecret);
    } catch {
      throw new ServiceUnavailableException("MFA configuration is unavailable");
    }
    if (!verifyTotp(secret, code))
      throw new UnauthorizedException("Invalid MFA code");
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: {
          mfaSecret: user.mfaPendingSecret,
          mfaPendingSecret: null,
          mfaEnabledAt: new Date(),
        },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    return { enabled: true };
  }
  async disableMfa(userId: string, currentPassword: string, code: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (
      !user?.mfaSecret ||
      !(await argon2.verify(user.passwordHash, currentPassword))
    )
      throw new UnauthorizedException("MFA verification failed");
    let valid = false;
    try {
      valid = verifyTotp(decryptTotpSecret(user.mfaSecret), code);
    } catch {
      throw new ServiceUnavailableException("MFA configuration is unavailable");
    }
    if (!valid) throw new UnauthorizedException("MFA verification failed");
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: {
          mfaSecret: null,
          mfaPendingSecret: null,
          mfaEnabledAt: null,
        },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    return { enabled: false };
  }
}
