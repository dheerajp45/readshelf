import { createHmac } from "node:crypto";
import {
  WEBHOOK_DELIVERY_HEADER,
  WEBHOOK_EVENT_HEADER,
  WEBHOOK_PREVIOUS_SIGNATURE_HEADER,
  WEBHOOK_SIGNATURE_HEADER,
  WEBHOOK_TIMESTAMP_HEADER,
} from "./m5-limits.js";

/**
 * Build signed headers for a webhook POST (D058, P017).
 *
 *   Authorization: Bearer <current secret>
 *   X-Readshelf-Signature: sha256=<hex, current secret>
 *   X-Readshelf-Signature-Previous: sha256=<hex, old secret>   (24 h after a rotation, D061)
 *
 * Both signatures cover `${timestamp}.${body}`. A receiver still holding the old secret checks the
 * Previous header. The main header keeps one value, so existing receivers need no change.
 */
export function buildWebhookHeaders(args: {
  body: string;
  secret: string;
  previousSecret?: string | null;
  deliveryId: string;
  eventId: string;
  nowSeconds?: number;
}): Record<string, string> {
  const ts = String(args.nowSeconds ?? Math.floor(Date.now() / 1000));
  const signature = signWebhookBody(args.secret, ts, args.body);
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${args.secret}`,
    [WEBHOOK_TIMESTAMP_HEADER]: ts,
    [WEBHOOK_SIGNATURE_HEADER]: `sha256=${signature}`,
    ...(args.previousSecret
      ? {
          [WEBHOOK_PREVIOUS_SIGNATURE_HEADER]: `sha256=${signWebhookBody(args.previousSecret, ts, args.body)}`,
        }
      : {}),
    [WEBHOOK_DELIVERY_HEADER]: args.deliveryId,
    [WEBHOOK_EVENT_HEADER]: args.eventId,
    "User-Agent": "Readshelf-Webhooks/1.0",
  };
}

/** HMAC-SHA256 over `${timestamp}.${body}` (receivers verify skew + signature). */
export function signWebhookBody(secret: string, timestamp: string, body: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${body}`, "utf8").digest("hex");
}

export function verifyWebhookSignature(args: {
  secret: string;
  timestamp: string;
  body: string;
  signatureHeader: string;
}): boolean {
  const expected = signWebhookBody(args.secret, args.timestamp, args.body);
  const got = args.signatureHeader.replace(/^sha256=/i, "").trim().toLowerCase();
  if (got.length !== expected.length) {return false;}
  // timing-safe-ish compare without importing timingSafeEqual for hex strings of equal length
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {diff |= expected.charCodeAt(i) ^ got.charCodeAt(i);}
  return diff === 0;
}
