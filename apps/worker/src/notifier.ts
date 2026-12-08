import { EventSeverity, PrismaClient } from "@prisma/client";
import IORedis from "ioredis";
import nodemailer, { Transporter } from "nodemailer";
import pino from "pino";

const log = pino({ level: process.env.LOG_LEVEL || "info" });
export interface Notification {
  type: string;
  severity: EventSeverity;
  message: string;
  dedupeKey: string;
  channelId?: string;
  recovery?: boolean;
}

export class Notifier {
  private mailer?: Transporter;
  constructor(
    private prisma: PrismaClient,
    private redis: IORedis,
  ) {
    if (process.env.EMAIL_ENABLED === "true" && process.env.SMTP_HOST)
      this.mailer = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: process.env.SMTP_SECURE === "true",
        auth: process.env.SMTP_USER
          ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
          : undefined,
      });
  }
  async send(input: Notification) {
    const cooldown = Number(process.env.NOTIFICATION_COOLDOWN_SECONDS || 300);
    const key = `tayo:notify:${input.recovery ? "recovery:" : ""}${input.dedupeKey}`;
    if (
      !input.recovery &&
      input.severity !== "INFO" &&
      (await this.prisma.alert.findFirst({
        where: { dedupeKey: input.dedupeKey, recoveredAt: null },
      }))
    )
      return false;
    if (!(await this.redis.set(key, "1", "EX", cooldown, "NX"))) return false;
    if (input.recovery)
      await this.prisma.alert.updateMany({
        where: { dedupeKey: input.dedupeKey, recoveredAt: null },
        data: { recoveredAt: new Date() },
      });
    else if (input.severity !== "INFO")
      await this.prisma.alert.create({
        data: {
          channelId: input.channelId,
          type: input.type,
          severity: input.severity,
          message: input.message,
          dedupeKey: input.dedupeKey,
        },
      });
    const prefix = input.recovery
      ? "✅ RECOVERED"
      : input.severity === "CRITICAL"
        ? "🚨 CRITICAL"
        : "⚠️ WARNING";
    const text = `${prefix} | TAYO IPTV\n${input.message}\n${new Date().toISOString()}`;
    await Promise.allSettled([
      this.telegram(text),
      this.email(`${prefix}: ${input.type}`, text),
    ]);
    await this.redis.publish(
      "tayo:events",
      JSON.stringify({
        type: "alert",
        severity: input.severity,
        message: input.message,
        recovery: input.recovery,
        at: new Date().toISOString(),
      }),
    );
    return true;
  }
  private async telegram(text: string) {
    if (
      process.env.TELEGRAM_ENABLED !== "true" ||
      !process.env.TELEGRAM_BOT_TOKEN ||
      !process.env.TELEGRAM_CHAT_ID
    )
      return;
    const response = await fetch(
      `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          chat_id: process.env.TELEGRAM_CHAT_ID,
          text,
          disable_web_page_preview: true,
        }),
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!response.ok) throw new Error(`Telegram returned ${response.status}`);
  }
  private async email(subject: string, text: string) {
    if (!this.mailer || !process.env.ALERT_EMAIL_TO) return;
    await this.mailer.sendMail({
      from: process.env.ALERT_EMAIL_FROM,
      to: process.env.ALERT_EMAIL_TO,
      subject,
      text,
    });
  }
  async safeSend(input: Notification) {
    try {
      return await this.send(input);
    } catch (error) {
      log.error({ error, type: input.type }, "notification failed");
      return false;
    }
  }
}
