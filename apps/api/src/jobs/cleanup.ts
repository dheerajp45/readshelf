import { prisma } from "../db.js";
import { errorMessage, isUserSweepKey, runUserSweep } from "../services/books.js";
import { IDEMPOTENCY_TTL_MS } from "../services/idempotency.js";
import { deleteObject, isStorageConfigured } from "../storage.js";

/**
 * Background cleanup inside Express (D088, D089, D087):
 *   1. Expired pending uploads → delete their object + row (abandoned uploads)
 *   2. Storage deletes that failed earlier → retry with backoff. Rows keyed `users/<id>/` are the
 *      delayed second sweep of a deleted account: every object under that prefix is removed.
 *   3. Old IdempotencyRecord rows (≈7 days)
 * On free hosts the server may sleep; this simply catches up when it wakes.
 */
const INTERVAL_MS = 5 * 60 * 1000;
const BATCH = 50;
const MAX_BACKOFF_MS = 24 * 60 * 60 * 1000;

let running = false;

export async function runCleanupOnce(
  now = new Date(),
): Promise<{ expired: number; retried: number; idempotency: number }> {
  let expiredCount = 0;
  let retriedCount = 0;

  if (isStorageConfigured()) {
    // 1. Abandoned uploads
    const expired = await prisma.pendingUpload.findMany({
      where: { expiresAt: { lt: now } },
      select: { id: true, storageKey: true },
      take: BATCH,
    });
    for (const pending of expired) {
      try {
        await deleteObject(pending.storageKey);
      } catch (error) {
        await prisma.pendingObjectDelete.upsert({
          where: { storageKey: pending.storageKey },
          create: { storageKey: pending.storageKey, lastError: errorMessage(error) },
          update: {},
        });
      }
      await prisma.pendingUpload.deleteMany({ where: { id: pending.id } });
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
        await prisma.pendingObjectDelete.delete({ where: { id: item.id } });
      } catch (error) {
        const attempts = item.attempts + 1;
        const backoff = Math.min(2 ** attempts * 60_000, MAX_BACKOFF_MS);
        await prisma.pendingObjectDelete.update({
          where: { id: item.id },
          data: { attempts, lastError: errorMessage(error), nextAttemptAt: new Date(now.getTime() + backoff) },
        });
      }
    }
    retriedCount = due.length;
  }

  // 3. Idempotency TTL (D087) — runs even without storage
  const idempotency = await prisma.idempotencyRecord.deleteMany({
    where: { createdAt: { lt: new Date(now.getTime() - IDEMPOTENCY_TTL_MS) } },
  });

  return { expired: expiredCount, retried: retriedCount, idempotency: idempotency.count };
}

export function startCleanupJob(): () => void {
  const tick = async () => {
    if (running) {return;} // never overlap runs
    running = true;
    try {
      const result = await runCleanupOnce();
      if (result.expired || result.retried || result.idempotency) {
        console.log(
          `[cleanup] removed ${result.expired} abandoned uploads, retried ${result.retried} deletes, purged ${result.idempotency} idempotency rows`,
        );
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
