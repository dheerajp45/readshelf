import { createHash, randomUUID } from "node:crypto";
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

/** `responseStatus` while the first request is still running. */
const IN_PROGRESS = 0;
/** A claim older than this belongs to a request that died with the server; the key may be used again. */
export const CLAIM_STALE_MS = 60_000;

export type IdempotencyClaim =
  | { kind: "claimed"; id: string }
  | { kind: "replay"; status: number; body: unknown }
  | { kind: "conflict" }
  | { kind: "in_progress" };

/**
 * Reserve user+key before doing any work, so two simultaneous requests can't both run (D045, D087).
 * The unique index decides the winner.
 */
export async function claimIdempotency(
  userId: string,
  key: string,
  fingerprint: string,
  now = new Date(),
): Promise<IdempotencyClaim> {
  const where = { userId_key: { userId, key } };
  const claim = {
    requestFingerprint: fingerprint,
    responseStatus: IN_PROGRESS,
    responseBody: {},
    createdAt: now,
  };
  const id = randomUUID();
  const created = await prisma.idempotencyRecord.createMany({
    data: [{ id, userId, key, ...claim }],
    skipDuplicates: true,
  });
  if (created.count === 1) {return { kind: "claimed", id };}

  const row = await prisma.idempotencyRecord.findUnique({ where });
  // Released between the two statements: the caller retries with the same key
  if (!row) {return { kind: "in_progress" };}
  if (row.requestFingerprint !== fingerprint) {return { kind: "conflict" };}
  if (row.responseStatus !== IN_PROGRESS) {
    return { kind: "replay", status: row.responseStatus, body: row.responseBody };
  }
  if (now.getTime() - row.createdAt.getTime() < CLAIM_STALE_MS) {return { kind: "in_progress" };}
  // A new id on takeover, so the abandoned request can no longer write its answer here
  const takenOver = await prisma.idempotencyRecord.updateMany({
    where: { id: row.id, responseStatus: IN_PROGRESS },
    data: { id, ...claim },
  });
  return takenOver.count === 1 ? { kind: "claimed", id } : { kind: "in_progress" };
}

/** Keep successful answers for replay. Anything else is forgotten, so a retry really tries again. */
export async function settleIdempotency(
  id: string,
  status: number,
  body: Prisma.InputJsonValue,
): Promise<void> {
  if (status >= 200 && status < 300) {
    await prisma.idempotencyRecord.updateMany({
      where: { id },
      data: { responseStatus: status, responseBody: body },
    });
    return;
  }
  await prisma.idempotencyRecord.deleteMany({ where: { id } });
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
