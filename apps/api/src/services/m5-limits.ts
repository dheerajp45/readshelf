/**
 * P017 / P018 implement-time numbers for Milestone 5 webhooks (D064, D066, D090).
 * Locked here so routes, worker, and tests share one source.
 * Personal API key constants live with D098 when that ships.
 */

/** Max webhook endpoints per user (D066). */
export const MAX_WEBHOOK_ENDPOINTS = 5;

/** Per-attempt limit for DNS, connecting, sending and the reply together (D066). */
export const WEBHOOK_DELIVERY_TIMEOUT_MS = 8000;

/** We only need the status; read at most this much of a reply. */
export const WEBHOOK_MAX_RESPONSE_BYTES = 4096;

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

/** Wait after each failed attempt: about 24 hours in total (D060). */
const RETRY_DELAYS_MS = [
  MINUTE / 2,
  2 * MINUTE,
  10 * MINUTE,
  30 * MINUTE,
  HOUR,
  2 * HOUR,
  4 * HOUR,
  8 * HOUR,
  8 * HOUR,
];

/** First try plus one per delay. */
export const WEBHOOK_MAX_ATTEMPTS = RETRY_DELAYS_MS.length + 1;

/** A claimed row belongs to one sender this long; after a crash it becomes due again. */
export const WEBHOOK_LEASE_MS = MINUTE;

/** Deliveries in flight at once: in total, and for one user. One endpoint gets one at a time. */
export const WEBHOOK_CONCURRENCY = 8;
export const WEBHOOK_CONCURRENCY_PER_USER = 2;

/** The old secret keeps signing this long after a rotation (D061). */
export const WEBHOOK_SECRET_OVERLAP_MS = 24 * HOUR;

/** An endpoint is switched off after this many failures in a row spanning at least this long. */
export const WEBHOOK_DISABLE_FAILURES = 10;
export const WEBHOOK_DISABLE_AFTER_MS = 24 * HOUR;

/** Accept timestamps within ± this many seconds (P017). Documented for receivers. */
export const WEBHOOK_TIMESTAMP_SKEW_SECONDS = 5 * 60;

/** HMAC / auth header names (P017). */
export const WEBHOOK_SIGNATURE_HEADER = "X-Readshelf-Signature";
/** Same format, signed with the old secret. Sent only for 24 h after a rotation. */
export const WEBHOOK_PREVIOUS_SIGNATURE_HEADER = "X-Readshelf-Signature-Previous";
export const WEBHOOK_TIMESTAMP_HEADER = "X-Readshelf-Timestamp";
export const WEBHOOK_DELIVERY_HEADER = "X-Readshelf-Delivery-Id";
export const WEBHOOK_EVENT_HEADER = "X-Readshelf-Event-Id";

export const ALL_WEBHOOK_EVENT_TYPES = [
  "progress.updated",
  "highlight.created",
  "highlight.updated",
  "highlight.deleted",
  "bookmark.created",
  "bookmark.updated",
  "bookmark.deleted",
  "note.created",
  "note.updated",
  "note.deleted",
  "offline_log.created",
  "session.started",
  "session.ended",
] as const;

export type WebhookEventType = (typeof ALL_WEBHOOK_EVENT_TYPES)[number];

export function isWebhookEventType(value: string): value is WebhookEventType {
  return (ALL_WEBHOOK_EVENT_TYPES as ReadonlyArray<string>).includes(value);
}

/** Wait after attempt N failed (1-based), ±20% so retries don't line up. */
export function webhookBackoffMs(attempt: number, random: () => number = Math.random): number {
  const index = Math.min(Math.max(attempt, 1), RETRY_DELAYS_MS.length) - 1;
  return Math.round(RETRY_DELAYS_MS[index]! * (0.8 + 0.4 * random()));
}

/** How long a failing endpoint's other waiting deliveries are held back. Caps at 15 minutes. */
export function endpointCooldownMs(consecutiveFailures: number): number {
  const doublings = Math.min(Math.max(consecutiveFailures, 1) - 1, 10);
  return Math.min(15 * MINUTE, (MINUTE / 2) * 2 ** doublings);
}
