import { Injectable } from "@nestjs/common";
import nodemailer from "nodemailer";

@Injectable()
export class NotificationService {
  async send(subject: string, text: string) {
    await Promise.allSettled([this.telegram(text), this.email(subject, text)]);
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
        body: JSON.stringify({ chat_id: process.env.TELEGRAM_CHAT_ID, text }),
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!response.ok) throw new Error(`Telegram returned ${response.status}`);
  }
  private async email(subject: string, text: string) {
    if (
      process.env.EMAIL_ENABLED !== "true" ||
      !process.env.SMTP_HOST ||
      !process.env.ALERT_EMAIL_TO
    )
      return;
    const mailer = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === "true",
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
        : undefined,
    });
    await mailer.sendMail({
      from: process.env.ALERT_EMAIL_FROM,
      to: process.env.ALERT_EMAIL_TO,
      subject,
      text,
    });
  }
}
