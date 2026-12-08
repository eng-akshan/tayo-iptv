import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { Payment, PrismaClient } from "@prisma/client";
import { createHmac, timingSafeEqual } from "crypto";
import { PrismaService } from "./core/prisma.service";

export type PaymentProvider = "EVC_PLUS" | "WAAFIPAY" | "EXTERNAL";
@Injectable()
export class PaymentsService {
  constructor(private prisma: PrismaService) {}
  private config(provider: PaymentProvider) {
    const prefix =
      provider === "EVC_PLUS"
        ? "EVC"
        : provider === "WAAFIPAY"
          ? "WAAFIPAY"
          : "EXTERNAL_PAYMENT";
    return {
      endpoint: process.env[`${prefix}_PAYMENT_ENDPOINT`],
      apiKey: process.env[`${prefix}_PAYMENT_API_KEY`],
    };
  }
  async initiate(
    subscriptionId: string,
    provider: PaymentProvider,
    idempotencyKey: string,
  ) {
    const existing = await this.prisma.payment.findUnique({
      where: { idempotencyKey },
    });
    if (existing) return existing;
    const subscription = await this.prisma.subscription.findUnique({
      where: { id: subscriptionId },
      include: { package: true, customer: true },
    });
    if (!subscription) throw new NotFoundException("Subscription not found");
    const payment = await this.prisma.payment.create({
      data: {
        subscriptionId,
        provider,
        idempotencyKey,
        amount: subscription.package.price,
        currency: subscription.package.currency,
        status: "PENDING",
      },
    });
    const config = this.config(provider);
    if (!config.endpoint || !config.apiKey) {
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: "CONFIGURATION_REQUIRED",
          failureReason: `${provider} adapter is not configured`,
        },
      });
      throw new ServiceUnavailableException(
        `${provider} payment adapter is not configured`,
      );
    }
    try {
      const response = await fetch(config.endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${config.apiKey}`,
          "idempotency-key": idempotencyKey,
        },
        body: JSON.stringify({
          reference: payment.id,
          amount: payment.amount.toString(),
          currency: payment.currency,
          customer: {
            id: subscription.customer.id,
            phone: subscription.customer.username,
          },
        }),
        signal: AbortSignal.timeout(20000),
      });
      const body: any = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(`Provider returned HTTP ${response.status}`);
      return this.prisma.payment.update({
        where: { id: payment.id },
        data: {
          externalId: String(
            body.externalId || body.transactionId || payment.id,
          ),
          status: "PENDING",
          metadata: { initiationAccepted: true },
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: { status: "FAILED", failureReason: message },
      });
      throw new ServiceUnavailableException(
        `Payment initiation failed: ${message}`,
      );
    }
  }
  async webhook(
    provider: PaymentProvider,
    raw: Buffer,
    signature: string,
    body: any,
  ) {
    const secret = process.env.PAYMENT_WEBHOOK_SECRET;
    if (!secret)
      throw new ServiceUnavailableException(
        "Payment webhook secret is not configured",
      );
    const expected = createHmac("sha256", secret).update(raw).digest();
    let received: Buffer;
    try {
      received = Buffer.from(signature, "hex");
    } catch {
      throw new UnauthorizedException("Invalid signature");
    }
    if (
      received.length !== expected.length ||
      !timingSafeEqual(received, expected)
    )
      throw new UnauthorizedException("Invalid signature");
    const paymentId = String(body.reference || body.paymentId || "");
    const externalId = body.externalId ? String(body.externalId) : undefined;
    if (!paymentId && !externalId)
      throw new BadRequestException("Payment reference is required");
    const status = String(body.status || "").toUpperCase();
    if (!["SUCCESS", "FAILED"].includes(status))
      throw new UnauthorizedException("Unsupported payment status");
    const references = [
      ...(paymentId ? [{ id: paymentId }] : []),
      ...(externalId ? [{ externalId }] : []),
    ];
    const payment = await this.prisma.payment.findFirst({
      where: { provider, OR: references },
    });
    if (!payment) throw new UnauthorizedException("Unknown payment");
    const updated = await this.prisma.payment.update({
      where: { id: payment.id },
      data: {
        status,
        externalId: externalId || payment.externalId,
        metadata: body,
      },
    });
    if (status === "SUCCESS")
      await this.prisma.subscription.update({
        where: { id: payment.subscriptionId },
        data: { status: "ACTIVE", suspendedAt: null },
      });
    return updated;
  }
  list() {
    return this.prisma.payment.findMany({
      take: 200,
      orderBy: { createdAt: "desc" },
      include: { subscription: { include: { customer: true, package: true } } },
    });
  }
}
