import nodemailer from "nodemailer";
import { env, isProduction } from "./env.js";

/**
 * Email sending (D086):
 * - Local dev (no SMTP settings): print the link to this console (D040).
 * - Production: dedicated project Gmail over SMTP via Nodemailer.
 * - Links are NEVER returned to the browser — otherwise anyone could verify any address.
 */
const smtpConfigured = Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);

const transporter = smtpConfigured
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    })
  : null;

type LinkEmail = {
  to: string;
  subject: string;
  intro: string;
  actionLabel: string;
  url: string;
  outro?: string;
};

export async function sendLinkEmail(mail: LinkEmail): Promise<void> {
  if (!transporter) {
    if (isProduction) {
      // Don't print secrets/links to production logs. Fix SMTP settings instead.
      console.error(`[email] SMTP is not configured — could not send "${mail.subject}".`);
      return;
    }
    console.log(
      [
        "",
        "──────── email (dev: printed, not sent) ────────",
        `To:      ${mail.to}`,
        `Subject: ${mail.subject}`,
        `${mail.actionLabel}: ${mail.url}`,
        "────────────────────────────────────────────────",
        "",
      ].join("\n"),
    );
    return;
  }

  const text = [mail.intro, "", `${mail.actionLabel}: ${mail.url}`, "", mail.outro ?? ""]
    .join("\n")
    .trim();

  const html = `
    <div style="font-family: Georgia, serif; font-size: 16px; line-height: 1.5; color: #1c1917; max-width: 480px">
      <p>${escapeHtml(mail.intro)}</p>
      <p><a href="${escapeHtml(mail.url)}" style="color: #1f513f">${escapeHtml(mail.actionLabel)}</a></p>
      ${mail.outro ? `<p style="color: #57534e; font-size: 14px">${escapeHtml(mail.outro)}</p>` : ""}
    </div>`;

  await transporter.sendMail({
    from: env.EMAIL_FROM ?? env.SMTP_USER,
    to: mail.to,
    subject: mail.subject,
    text,
    html,
  });
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', "&amp;")
    .replaceAll('<', "&lt;")
    .replaceAll('>', "&gt;")
    .replaceAll('"', "&quot;");
}
