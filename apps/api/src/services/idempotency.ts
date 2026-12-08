import { createHash } from "node:crypto";
import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../db.js";
import { AppError } from "../errors.js";

/** Idempotency rows older than this are deleted by the cleanup job (D087). */
export const IDEMPOTENCY_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function fingerprintRequest(method: string, path: string, body: unknown): string {
  const raw = `${method.toUpperCase()}\n${path}\n${stableStringify(body)}`;
  return createHash("sha256").update(raw).digest("hex");
}

function stableStringify(value: unknown): string {
  if (value === undefined) {return "";}
  if (value === null || typeof value !== "object") {return JSON.stringify(value);}
  if (Array.isArray(value)) {return `[${value.map(stableStringify).join(",")}]`;}
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(",")}}`;
}

export type IdempotencyHit =
  | { kind: "miss" }
  | { kind: "replay"; status: number; body: unknown }
  | { kind: "conflict" };

/** Look up a prior response for this user+key. */
export async function lookupIdempotency(
  userId: string,
  key: string,
  fingerprint: string,
): Promise<IdempotencyHit> {
  const row = await prisma.idempotencyRecord.findUnique({
    where: { userId_key: { userId, key } },
  });
  if (!row) {return { kind: "miss" };}
  if (row.requestFingerprint !== fingerprint) {return { kind: "conflict" };}
  return { kind: "replay", status: row.responseStatus, body: row.responseBody };
}

export async function saveIdempotency(args: {
  userId: string;
  key: string;
  fingerprint: string;
  status: number;
  body: Prisma.InputJsonValue;
}) {
  await prisma.idempotencyRecord.upsert({
    where: { userId_key: { userId: args.userId, key: args.key } },
    create: {
      userId: args.userId,
      key: args.key,
      requestFingerprint: args.fingerprint,
      responseStatus: args.status,
      responseBody: args.body,
    },
    update: {
      // Same key + same fingerprint already returned; keep first response.
    },
  });
}

export function requireIdempotencyKey(header: string | Array<string> | undefined): string {
  const raw = Array.isArray(header) ? header[0] : header;
  if (!raw || typeof raw !== "string") {
    throw new AppError(
      400,
      "IDEMPOTENCY_KEY_REQUIRED",
      "Send an Idempotency-Key header for this request.",
    );
  }
  const key = raw.trim();
  if (key.length < 8 || key.length > 128) {
    throw new AppError(400, "VALIDATION_ERROR", "Idempotency-Key must be 8–128 characters.");
  }
  return key;
}
