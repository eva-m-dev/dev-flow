import nodemailer from "nodemailer";
import type { Environment } from "../config/env.ts";
import { ApiError } from "../utils/api-error.ts";

export interface MailService {
  sendPasswordReset(email: string, token: string): Promise<void>;
}

export interface InvitationMailService {
  sendInvitation(email: string, token: string, projectName: string): Promise<void>;
}

export function createMailService(config: Environment): MailService & InvitationMailService {
  const transport = nodemailer.createTransport({
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure: config.SMTP_SECURE,
    requireTLS: config.NODE_ENV === "production",
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 10_000,
    disableFileAccess: true,
    disableUrlAccess: true,
    ...(config.SMTP_USER && config.SMTP_PASSWORD ? {
      auth: { user: config.SMTP_USER, pass: config.SMTP_PASSWORD },
    } : {}),
  });

  return {
    async sendInvitation(email, token, projectName) {
      const url = new URL("/invitations/accept", config.FRONTEND_URL);
      url.searchParams.set("token", token);
      try {
        await transport.sendMail({
          from: config.SMTP_FROM,
          to: { address: email, name: "" },
          subject: "Your DevFlow project invitation",
          text: `You have been invited to join ${projectName} on DevFlow.\n\n${url.toString()}\n\nSign in or register with this email address to accept. This link expires in seven days.`,
        });
      } catch (error) {
        throw new ApiError(503, "EMAIL_UNAVAILABLE", "Unable to send the invitation email. Please try again later.", { cause: error });
      }
    },
    async sendPasswordReset(email, token) {
      const url = new URL("/reset-password", config.FRONTEND_URL);
      url.searchParams.set("token", token);
      try {
        await transport.sendMail({
          from: config.SMTP_FROM,
          to: { address: email, name: "" },
          subject: "Reset your DevFlow password",
          text: `Reset your DevFlow password:\n\n${url.toString()}\n\nThis link expires in one hour and can only be used once. If you did not request it, ignore this email.`,
        });
      } catch (error) {
        throw new ApiError(503, "EMAIL_UNAVAILABLE", "Unable to send a reset email. Please try again later.", { cause: error });
      }
    },
  };
}
