import nodemailer from "nodemailer";
import { getSmtpConfig } from "@/config/env";
import { logger } from "@/shared/utils/logger";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface EmailDeliveryResult {
  mode: "SMTP" | "DEV_LOGGER";
  messageId?: string;
}

export async function deliverEmailNotification(
  message: EmailMessage,
): Promise<EmailDeliveryResult> {
  const smtp = getSmtpConfig();

  if (!smtp.configured) {
    logger.info("Development notification logger (SMTP not configured)", {
      service: "notification-mailer",
      to: message.to,
      subject: message.subject,
      preview: message.text.slice(0, 240),
    });
    return { mode: "DEV_LOGGER" };
  }

  const transporter = nodemailer.createTransport({
    host: smtp.SMTP_HOST,
    port: smtp.SMTP_PORT,
    secure: smtp.SMTP_PORT === 465,
    auth:
      smtp.SMTP_USER && smtp.SMTP_PASSWORD
        ? {
            user: smtp.SMTP_USER,
            pass: smtp.SMTP_PASSWORD,
          }
        : undefined,
  });

  const info = await transporter.sendMail({
    from: smtp.SMTP_FROM,
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
  });

  return {
    mode: "SMTP",
    messageId: info.messageId,
  };
}
