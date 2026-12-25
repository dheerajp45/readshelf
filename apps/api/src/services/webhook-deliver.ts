import { prisma } from "../db.js";
import { env } from "../env.js";
import type { Prisma } from "../generated/prisma/client.js";
import { decryptSecret } from "./crypto-secret.js";
import {
  WEBHOOK_DELIVERY_TIMEOUT_MS,
  WEBHOOK_DISABLE_AFTER_MS,
  WEBHOOK_DISABLE_FAILURES,
  WEBHOOK_LEASE_MS,
  WEBHOOK_MAX_ATTEMPTS,
  endpointCooldownMs,
  webhookBackoffMs,
} from "./m5-limits.js";
import { sendWebhook } from "./webhook-http.js";
import type { DeliveryResult } from "./webhook-http.js";
import { buildWebhookHeaders } from "./webhook-sign.js";

export type { DeliveryResult } from "./webhook-http.js";

export type SendWebhook = (args: {
  url: string;
  headers: Record<string, string>;
  body: string;
}) => Promise<DeliveryResult>;

export const WEBHOOK_OFF_ERROR = "This webhook is turned off.";
const AUTO_DISABLED_REASON = "Turned off because deliveries kept failing for more than a day.";

const notSent = (error: string): DeliveryResult => ({ ok: false, statusCode: null, error });

/**
 * A claim moves nextAttemptAt into the future in one conditional UPDATE, so only one sender wins.
 * That exact time is also the proof of ownership: later writes require it to be unchanged. If the
 * process dies, the row simply becomes due again when the lease runs out.
 */
export function newLease(now = new Date()): Date {
  return new Date(now.getTime() + WEBHOOK_LEASE_MS);
}

async function claimOutboxRow(id: string): Promise<Date | null> {
  const now = new Date();
  const lease = newLease(now);
  const claimed = await prisma.webhookOutbox.updateMany({
    where: { id, status: "pending", nextAttemptAt: { lte: now } },
    data: { nextAttemptAt: lease, attempts: { increment: 1 } },
  });
  return claimed.count === 1 ? lease : null;
}

/** Claim and deliver one due row. */
export async function deliverOutboxRow(
  outboxId: string,
  send: SendWebhook = sendWebhook,
): Promise<DeliveryResult> {
  if (!env.WEBHOOKS_ENABLED) {return notSent("Webhooks are off.");}
  const lease = await claimOutboxRow(outboxId);
  return lease ? deliverClaimedRow(outboxId, lease, { send }) : notSent("Not pending");
}

/**
 * Deliver a row the caller holds the lease for (its `attempts` already counts this try).
 * `once` is for test sends: no retries, and a failure doesn't count against the endpoint.
 */
export async function deliverClaimedRow(
  outboxId: string,
  lease: Date,
  options: { send?: SendWebhook; once?: boolean } = {},
): Promise<DeliveryResult> {
  if (!env.WEBHOOKS_ENABLED) {return notSent("Webhooks are off.");}
  const row = await prisma.webhookOutbox.findFirst({
    where: { id: outboxId, status: "pending", nextAttemptAt: lease },
    include: { endpoint: true, event: true },
  });
  if (!row) {return notSent("Not pending");}
  const owned = { id: row.id, status: "pending" as const, nextAttemptAt: lease };

  // Off, or every try ended in a crash
  if (!row.endpoint.enabled || row.attempts > WEBHOOK_MAX_ATTEMPTS) {
    const error = row.endpoint.enabled ? (row.lastError ?? "Delivery failed.") : WEBHOOK_OFF_ERROR;
    await prisma.webhookOutbox.updateMany({ where: owned, data: { status: "failed", lastError: error } });
    return notSent(error);
  }

  const body = JSON.stringify({
    id: row.event.id,
    type: row.event.type,
    userId: row.event.userId,
    bookId: row.event.bookId,
    createdAt: row.event.createdAt.toISOString(),
    payload: row.event.payload,
  });

  let headers: Record<string, string>;
  try {
    headers = buildWebhookHeaders({
      body,
      secret: decryptSecret(row.endpoint.secretEncrypted),
      previousSecret: previousSecret(row.endpoint),
      deliveryId: row.id,
      eventId: row.event.id,
    });
  } catch {
    const result = notSent("Couldn't sign this delivery. Make a new secret for this webhook.");
    await finish(row, lease, result, options.once ?? false);
    return result;
  }

  // Too little lease left (slow database): another sender could take over while we're sending.
  if (lease.getTime() - Date.now() < WEBHOOK_DELIVERY_TIMEOUT_MS * 2) {return notSent("Not sent yet.");}

  const result = await (options.send ?? sendWebhook)({ url: row.endpoint.url, headers, body });
  await finish(row, lease, result, options.once ?? false);
  return result;
}

/** The old secret while its overlap lasts (D061). */
function previousSecret(endpoint: {
  secondarySecretEncrypted: string | null;
  secondarySecretExpiresAt: Date | null;
}): string | null {
  const { secondarySecretEncrypted: secret, secondarySecretExpiresAt: until } = endpoint;
  if (!secret || !until || until.getTime() <= Date.now()) {return null;}
  try {
    return decryptSecret(secret);
  } catch {
    return null;
  }
}

/** Wait out a busy pool: a result that isn't saved means sending again. Well inside the lease. */
const SAVE_OPTIONS = { maxWait: 10_000, timeout: 10_000 };

type SentRow = { id: string; endpointId: string; attempts: number; endpoint: { url: string } };

/** Save the result: outbox row, delivery log, and the endpoint's health. */
async function finish(row: SentRow, lease: Date, result: DeliveryResult, once: boolean): Promise<void> {
  await prisma.$transaction(async (tx) => {
    // Endpoint first, like a delete does, so the two can't deadlock
    const [endpoint] = await tx.$queryRaw<Array<{ url: string; consecutiveFailures: number }>>`
      SELECT "url", "consecutiveFailures" FROM "WebhookEndpoint"
      WHERE "id" = ${row.endpointId}::uuid FOR UPDATE`;
    if (!endpoint) {return;}

    const now = new Date();
    const last = once || row.attempts >= WEBHOOK_MAX_ATTEMPTS;
    let data: Prisma.WebhookOutboxUpdateManyMutationInput;
    if (result.ok) {
      data = { status: "delivered", lastError: null };
    } else if (last) {
      data = { status: "failed", lastError: result.error };
    } else {
      data = {
        lastError: result.error,
        nextAttemptAt: new Date(now.getTime() + webhookBackoffMs(row.attempts)),
      };
    }
    const saved = await tx.webhookOutbox.updateMany({
      // A success is a fact even if the lease was lost
      where: result.ok ? { id: row.id } : { id: row.id, status: "pending", nextAttemptAt: lease },
      data,
    });
    if (saved.count === 0) {return;}

    await tx.webhookDeliveryLog.create({
      data: {
        outboxId: row.id,
        endpointId: row.endpointId,
        attempt: row.attempts,
        statusCode: result.statusCode,
        error: result.error,
      },
    });

    if (endpoint.url !== row.endpoint.url) {return;} // says nothing about the new address
    if (result.ok) {
      if (endpoint.consecutiveFailures > 0) {
        await tx.webhookEndpoint.update({ where: { id: row.endpointId }, data: { consecutiveFailures: 0 } });
      }
    } else if (!once) {
      await recordEndpointFailure(tx, row.endpointId, endpoint.consecutiveFailures + 1, now);
    }
  }, SAVE_OPTIONS);
}

/** Hold back the endpoint's other deliveries, or switch it off after a day of failures. */
async function recordEndpointFailure(
  tx: Prisma.TransactionClient,
  endpointId: string,
  failures: number,
  now: Date,
): Promise<void> {
  if (
    failures >= WEBHOOK_DISABLE_FAILURES &&
    (await failingSince(tx, endpointId, failures)) <= now.getTime() - WEBHOOK_DISABLE_AFTER_MS
  ) {
    await tx.webhookEndpoint.update({
      where: { id: endpointId },
      data: { enabled: false, disabledReason: AUTO_DISABLED_REASON, consecutiveFailures: failures },
    });
    await failPendingRows(tx, endpointId);
    return;
  }
  await tx.webhookEndpoint.update({ where: { id: endpointId }, data: { consecutiveFailures: failures } });
  // Only due rows: a time in the future is either a lease or a retry already planned
  await tx.webhookOutbox.updateMany({
    where: { endpointId, status: "pending", nextAttemptAt: { lte: now } },
    data: { nextAttemptAt: new Date(now.getTime() + endpointCooldownMs(failures)) },
  });
}

/** When the current run of failures began, from the delivery log. */
async function failingSince(tx: Prisma.TransactionClient, endpointId: string, failures: number): Promise<number> {
  const select = { createdAt: true };
  const first =
    (await tx.webhookDeliveryLog.findFirst({
      where: { endpointId },
      orderBy: { createdAt: "desc" },
      skip: failures - 1,
      select,
    })) ??
    // Older entries were cleaned up
    (await tx.webhookDeliveryLog.findFirst({ where: { endpointId }, orderBy: { createdAt: "asc" }, select }));
  return first?.createdAt.getTime() ?? Number.POSITIVE_INFINITY;
}

/** A webhook that is off sends nothing later, not even what was waiting. */
export async function failPendingRows(tx: Prisma.TransactionClient, endpointId: string): Promise<void> {
  await tx.webhookOutbox.updateMany({
    where: { endpointId, status: "pending" },
    data: { status: "failed", lastError: WEBHOOK_OFF_ERROR },
  });
}
