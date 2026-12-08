import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../core/prisma.service";
import argon2 from "argon2";

export interface CustomerInput {
  name: string;
  email?: string;
  username: string;
  password: string;
}
export interface PackageInput {
  name: string;
  description?: string;
  durationDays: number;
  maxConnections: number;
  deviceLimit: number;
  price: number;
  currency: string;
  channelIds: string[];
}

@Injectable()
export class SubscribersService {
  constructor(private prisma: PrismaService) {}
  customers() {
    return this.prisma.customer.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        email: true,
        username: true,
        enabled: true,
        status: true,
        lastLoginAt: true,
        createdAt: true,
        _count: { select: { devices: true, subscriptions: true } },
        subscriptions: {
          take: 1,
          orderBy: { expiresAt: "desc" },
          include: { package: true },
        },
      },
    });
  }
  async createCustomer(input: CustomerInput) {
    const { password, ...data } = input;
    return this.prisma.customer.create({
      data: {
        ...data,
        email: data.email?.toLowerCase(),
        username: data.username.toLowerCase(),
        passwordHash: await argon2.hash(password),
      },
      select: {
        id: true,
        name: true,
        email: true,
        username: true,
        status: true,
        createdAt: true,
      },
    });
  }
  async setCustomerState(id: string, enabled: boolean) {
    return this.prisma.customer.update({
      where: { id },
      data: { enabled, status: enabled ? "ACTIVE" : "SUSPENDED" },
    });
  }
  async resetPassword(id: string, password: string) {
    await this.prisma.customer.update({
      where: { id },
      data: { passwordHash: await argon2.hash(password) },
    });
    await this.prisma.playbackCredential.updateMany({
      where: { customerId: id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { ok: true };
  }
  packages() {
    return this.prisma.package.findMany({
      orderBy: { name: "asc" },
      include: {
        channels: {
          include: {
            channel: { select: { id: true, number: true, name: true } },
          },
        },
        _count: { select: { subscriptions: true } },
      },
    });
  }
  createPackage(input: PackageInput) {
    const { channelIds, ...data } = input;
    return this.prisma.package.create({
      data: {
        ...data,
        channels: { create: channelIds.map((channelId) => ({ channelId })) },
      },
      include: { channels: true },
    });
  }
  async updatePackage(id: string, input: Partial<PackageInput>) {
    const { channelIds, ...data } = input;
    return this.prisma.$transaction(async (tx) => {
      if (channelIds) {
        await tx.packageChannel.deleteMany({ where: { packageId: id } });
        await tx.packageChannel.createMany({
          data: channelIds.map((channelId) => ({ packageId: id, channelId })),
        });
      }
      return tx.package.update({ where: { id }, data });
    });
  }
  subscriptions() {
    return this.prisma.subscription.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        customer: { select: { id: true, name: true, username: true } },
        package: true,
      },
    });
  }
  async createSubscription(
    customerId: string,
    packageId: string,
    startsAt?: Date,
    expiresAt?: Date,
  ) {
    const plan = await this.prisma.package.findUnique({
      where: { id: packageId },
    });
    if (!plan?.enabled)
      throw new NotFoundException("Package not found or disabled");
    const start = startsAt || new Date();
    const expiry =
      expiresAt || new Date(start.getTime() + plan.durationDays * 86400000);
    if (expiry <= start)
      throw new BadRequestException("Expiration must be after start");
    return this.prisma.subscription.create({
      data: {
        customerId,
        packageId,
        startsAt: start,
        expiresAt: expiry,
        status: "ACTIVE",
      },
      include: { customer: true, package: true },
    });
  }
  async renewSubscription(id: string, days?: number) {
    const subscription = await this.prisma.subscription.findUnique({
      where: { id },
      include: { package: true },
    });
    if (!subscription) throw new NotFoundException();
    const duration = days || subscription.package.durationDays;
    const base =
      subscription.expiresAt > new Date() ? subscription.expiresAt : new Date();
    return this.prisma.subscription.update({
      where: { id },
      data: {
        expiresAt: new Date(base.getTime() + duration * 86400000),
        status: "ACTIVE",
        suspendedAt: null,
      },
    });
  }
  suspendSubscription(id: string) {
    return this.prisma.subscription.update({
      where: { id },
      data: { status: "SUSPENDED", suspendedAt: new Date() },
    });
  }
}
