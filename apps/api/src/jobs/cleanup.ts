import { prisma } from "../db.js";
import {
  errorMessage,
  isUserSweepKey,
  queueObjectDelete,
  runUserSweep,
} from "../services/books.js";
import { IDEMPOTENCY_TTL_MS } from "../services/idempotency.js";
import { ACCOUNT_RESWEEP_DELAY_MS } from "../services/limits.js";
import { deleteObject, isStorageConfigured } from "../storage.js";

/**
 * Background cleanup inside Express (D088, D089, D087):
 *   1. Expired pending uploads → forget the row, delete the object once its link is dead
 *   2. Storage deletes that failed earlier → retry with backoff. Rows keyed `users/<id>/` are the
 *      delayed second sweep of a deleted account: every object under that prefix is removed.
 *   3. Old rows nobody needs any more (see purgeOldRows)
 * On free hosts the server may sleep; this simply catches up when it wakes.
 */
const INTERVAL_MS = 5 * 60 * 1000;
const BATCH = 50;
const MAX_BACKOFF_MS = 24 * 60 * 60 * 1000;

let running = false;

export async function runCleanupOnce(
  now = new Date(),
) {
  let expiredCount = 0;
  let retriedCount = 0;

  if (isStorageConfigured()) {
    // 1. Abandoned uploads
    const expired = await prisma.pendingUpload.findMany({
      where: { expiresAt: { lt: now } },
      select: { id: true, storageKey: true, createdAt: true },
      take: BATCH,
    });
    for (const pending of expired) {
      // Whoever removes the row owns the file: a finalize running right now either wins or finds it gone
      await prisma.$transaction(async (tx) => {
        const claimed = await tx.pendingUpload.deleteMany({ where: { id: pending.id } });
        if (claimed.count === 1) {
          await queueObjectDelete(
            pending.storageKey,
            new Date(pending.createdAt.getTime() + ACCOUNT_RESWEEP_DELAY_MS),
            tx,
          );
        }
      });
    }
    expiredCount = expired.length;

    // 2. Retry failed deletes
    const due = await prisma.pendingObjectDelete.findMany({
      where: { nextAttemptAt: { lte: now } },
      orderBy: { nextAttemptAt: "asc" },
      take: BATCH,
    });
    for (const item of due) {
      try {
        if (isUserSweepKey(item.storageKey)) {
          await runUserSweep(item.storageKey);
        } else {
          await deleteObject(item.storageKey);
        }
        await prisma.pendingObjectDelete.deleteMany({ where: { id: item.id } });
      } catch (error) {
        const attempts = item.attempts + 1;
        const backoff = Math.min(2 ** attempts * 60_000, MAX_BACKOFF_MS);
        await prisma.pendingObjectDelete.updateMany({
          where: { id: item.id },
          data: { attempts, lastError: errorMessage(error), nextAttemptAt: new Date(now.getTime() + backoff) },
        });
      }
    }
    retriedCount = due.length;
  }

  // 3. Runs even without storage
  const purged = await purgeOldRows(now);

  return { expired: expiredCount, retried: retriedCount, ...purged };
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** Activity events and webhook history (D121). Reading time and progress live elsewhere and stay. */
export const EVENT_RETENTION_MS = 90 * DAY_MS;
export const STALE_DEVICE_MS = 365 * DAY_MS;

/** Delete what has served its purpose, so the free database doesn't slowly fill up. */
export async function purgeOldRows(now = new Date()) {
  const before = (age: number) => ({ lt: new Date(now.getTime() - age) });
  const idempotency = await prisma.idempotencyRecord.deleteMany({
    where: { createdAt: before(IDEMPOTENCY_TTL_MS) },
  });
  // Webhook outbox rows and delivery logs go with their event
  const events = await prisma.activityEvent.deleteMany({
    where: { createdAt: before(EVENT_RETENTION_MS) },
  });
  const sessions = await prisma.session.deleteMany({ where: { expiresAt: { lt: now } } });
  const verifications = await prisma.verification.deleteMany({ where: { expiresAt: { lt: now } } });
  const devices = await prisma.device.deleteMany({
    where: { lastSeenAt: before(STALE_DEVICE_MS) },
  });
  return {
    idempotency: idempotency.count,
    events: events.count,
    sessions: sessions.count,
    verifications: verifications.count,
    devices: devices.count,
  };
}

export function startCleanupJob(): () => void {
  const tick = async () => {
    if (running) {return;} // never overlap runs
    running = true;
    try {
      const result = await runCleanupOnce();
      if (Object.values(result).some((count) => count > 0)) {
        console.log("[cleanup]", JSON.stringify(result));
      }
    } catch (error) {
      console.error("[cleanup] run failed", error);
    } finally {
      running = false;
    }
  };

  const first = setTimeout(tick, 30_000); // shortly after boot (also catches up after sleep)
  const timer = setInterval(tick, INTERVAL_MS);
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}
