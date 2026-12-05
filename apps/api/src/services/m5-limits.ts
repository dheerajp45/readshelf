/**
 * P017 / P018 implement-time numbers for Milestone 5 (D064, D066, D090, D098).
 * Locked here so routes, worker, and tests share one source.
 */

/** Max webhook endpoints per user (D066). */
export const MAX_WEBHOOK_ENDPOINTS = 5;

/** Max personal API keys per user (D098). */
export const MAX_API_KEYS = 10;

/** Per-attempt HTTP timeout for webhook delivery (D066). */
export const WEBHOOK_DELIVERY_TIMEOUT_MS = 8_000;

/** Cap retries with exponential backoff (D060). */
export const WEBHOOK_MAX_ATTEMPTS = 8;

/** Accept timestamps within ± this many seconds (P017). Documented for receivers. */
export const WEBHOOK_TIMESTAMP_SKEW_SECONDS = 5 * 60;

/** HMAC / auth header names (P017). */
export const WEBHOOK_SIGNATURE_HEADER = "X-Readshelf-Signature";
export const WEBHOOK_TIMESTAMP_HEADER = "X-Readshelf-Timestamp";
export const WEBHOOK_DELIVERY_HEADER = "X-Readshelf-Delivery-Id";
export const WEBHOOK_EVENT_HEADER = "X-Readshelf-Event-Id";

/** Personal API key prefix (D098) — Readshelf. */
export const API_KEY_PREFIX = "rs_";

/** How often we refresh ApiKey.lastUsedAt (D098). */
export const API_KEY_LAST_USED_MIN_INTERVAL_MS = 60 * 60 * 1000;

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
  return (ALL_WEBHOOK_EVENT_TYPES as readonly string[]).includes(value);
}

/** Backoff after attempt N failed (1-based). Caps at 1 hour. */
export function webhookBackoffMs(attempt: number): number {
  const hour = 60 * 60 * 1000;
  if (attempt >= 12) return hour;
  return Math.min(hour, 1000 * 2 ** attempt);
}
