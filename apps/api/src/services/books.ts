import { prisma } from "../db.js";
import type { Prisma } from "../generated/prisma/client.js";
import { deleteObject, isStorageConfigured, listObjectKeys } from "../storage.js";
import { ACCOUNT_RESWEEP_DELAY_MS } from "./limits.js";

/**
 * Delete a storage object now; if that fails, remember it so the cleanup job retries (D088).
 * Never leaves a silent orphan.
 */
export async function deleteObjectOrQueue(storageKey: string): Promise<boolean> {
  try {
    await deleteObject(storageKey);
    return true;
  } catch (error) {
    console.warn(`[storage] delete failed for ${storageKey}, queued for retry`, error);
    await prisma.pendingObjectDelete.upsert({
      where: { storageKey },
      create: { storageKey, lastError: errorMessage(error) },
      update: {},
    });
    return false;
  }
}

/** Delete an object at a later time, e.g. once every upload link to it has expired. */
export async function queueObjectDelete(
  storageKey: string,
  notBefore: Date,
  db: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<void> {
  await db.pendingObjectDelete.upsert({
    where: { storageKey },
    create: { storageKey, nextAttemptAt: notBefore },
    update: { nextAttemptAt: notBefore },
  });
}

/**
 * Delete one book: DB row first (annotations etc. cascade), then the file (D032).
 * Returns the title and whether the files are already gone (used by moderation records).
 */
export async function deleteBook(
  userId: string,
  bookId: string,
): Promise<{ title: string; filesDeleted: boolean } | null> {
  const book = await prisma.$transaction(async (tx) => {
    // Same per-user lock as saveCover, so the cover key read here can't be replaced before the delete.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId}::uuid FOR UPDATE`;
    const found = await tx.book.findFirst({
      where: { id: bookId, userId },
      select: { id: true, title: true, storageKey: true, coverStorageKey: true },
    });
    if (found) {await tx.book.delete({ where: { id: found.id } });}
    return found;
  });
  if (!book) {return null;}

  // Storage only after the commit.
  let filesDeleted = await deleteObjectOrQueue(book.storageKey);
  if (book.coverStorageKey) {
    filesDeleted = (await deleteObjectOrQueue(book.coverStorageKey)) && filesDeleted;
  }
  return { title: book.title, filesDeleted };
}

/**
 * Account deletion (D094): delete every object the user owns.
 * Called by Better Auth right before the User row is deleted (rows then cascade).
 */
export async function deleteAllUserObjects(userId: string): Promise<void> {
  const [books, pending] = await Promise.all([
    prisma.book.findMany({ where: { userId }, select: { storageKey: true, coverStorageKey: true } }),
    prisma.pendingUpload.findMany({ where: { userId }, select: { storageKey: true } }),
  ]);

  const keys = [
    ...books.flatMap((b) => [b.storageKey, b.coverStorageKey]),
    ...pending.map((p) => p.storageKey),
  ].filter((key): key is string => Boolean(key));

  // Sequential on purpose: free-tier storage APIs dislike bursts, and failures get queued anyway.
  for (const key of keys) {
    await deleteObjectOrQueue(key);
  }
}

/** Storage prefix that holds every object a user owns (book files, pending uploads, covers). */
export function userStoragePrefix(userId: string): string {
  // Never let a bad id widen the sweep to other users' objects
  if (!/^[0-9a-f-]{36}$/i.test(userId)) {throw new Error(`Refusing storage prefix for user id ${userId}`);}
  return `users/${userId}/`;
}

/**
 * Account deletion, second pass (D094 / D112): runs AFTER the User row is gone and removes every
 * object left under `users/<id>/`. This catches objects written by a finalize or cover upload that
 * was in flight while the key list above was read. Any write that lands after this sweep sees the
 * user/book missing and deletes its own object (see services/covers.ts and books finalize).
 * Never throws: the account is already deleted, so failures are logged and queued for retry.
 */
export async function sweepUserObjects(userId: string): Promise<number> {
  if (!isStorageConfigured()) {return 0;}
  let swept = 0;
  try {
    for await (const key of listObjectKeys(userStoragePrefix(userId))) {
      await deleteObjectOrQueue(key);
      swept++;
    }
  } catch (error) {
    console.warn(`[storage] sweep of deleted user ${userId} failed`, error);
  }
  return swept;
}

const USER_PREFIX = /^users\/[0-9a-f-]{36}\/$/i;

/** True for a queued delayed-sweep row (`users/<id>/`) rather than a single object key. */
export function isUserSweepKey(storageKey: string): boolean {
  return USER_PREFIX.test(storageKey);
}

/**
 * Account deletion, third pass: queue one more prefix sweep for after every upload link the user
 * could still hold has expired (ACCOUNT_RESWEEP_DELAY_MS). Stored as a PendingObjectDelete row so
 * it survives restarts and sleeping free hosts; the cleanup job runs it when due. Never throws.
 */
export async function scheduleDelayedUserSweep(userId: string, now = new Date()): Promise<void> {
  try {
    const storageKey = userStoragePrefix(userId);
    const nextAttemptAt = new Date(now.getTime() + ACCOUNT_RESWEEP_DELAY_MS);
    await prisma.pendingObjectDelete.upsert({
      where: { storageKey },
      create: { storageKey, nextAttemptAt },
      update: { nextAttemptAt, attempts: 0, lastError: null },
    });
  } catch (error) {
    console.warn(`[storage] could not schedule the delayed sweep for deleted user ${userId}`, error);
  }
}

/**
 * Run a queued user-prefix sweep. Throws if listing fails so the cleanup job retries with backoff;
 * single objects that fail to delete are queued on their own by deleteObjectOrQueue.
 */
export async function runUserSweep(prefix: string): Promise<number> {
  if (!isUserSweepKey(prefix)) {throw new Error(`Refusing to sweep ${prefix}`);}
  let swept = 0;
  for await (const key of listObjectKeys(prefix)) {
    await deleteObjectOrQueue(key);
    swept++;
  }
  return swept;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message.slice(0, 500) : String(error).slice(0, 500);
}
