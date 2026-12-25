import { randomUUID } from "node:crypto";
import { prisma } from "../db.js";
import type { Prisma } from "../generated/prisma/client.js";
import { AppError } from "../errors.js";
import { isStorageConfigured, presignDownload, putObject } from "../storage.js";
import { deleteObjectOrQueue } from "./books.js";
import {
  COVER_URL_MIN_LIFE_MS,
  COVER_URL_WINDOW_MS,
  USER_QUOTA_BYTES,
  computeUsedBytes,
} from "./limits.js";

export type CoverImage = { bytes: Uint8Array; ext: string; mime: string };

const bookNotFound = () => new AppError(404, "BOOK_NOT_FOUND", "This book isn't in your library.");
const quotaExceeded = () =>
  new AppError(
    409,
    "QUOTA_EXCEEDED",
    "This cover would go over your 250 MB library limit. Delete a book to make room.",
  );

/** A fresh random name per cover, so a replaced cover never serves stale cached bytes (D112). */
export function coverStorageKey(userId: string, bookId: string, ext: string): string {
  return `users/${userId}/books/${bookId}/cover-${randomUUID()}.${ext}`;
}

/** Signed cover link that stays identical within the hour, so the browser's cached image is reused. */
export async function coverUrl(storageKey: string | null, now = Date.now()): Promise<string | null> {
  if (!storageKey || !isStorageConfigured()) {return null;}
  const signedAt = new Date(Math.floor(now / COVER_URL_WINDOW_MS) * COVER_URL_WINDOW_MS);
  return presignDownload(storageKey, (COVER_URL_WINDOW_MS + COVER_URL_MIN_LIFE_MS) / 1000, signedAt);
}

/** Library usage without this book's current cover (that one is about to be replaced). */
async function usedBytesExcludingCover(
  db: Prisma.TransactionClient | typeof prisma,
  userId: string,
  bookId: string,
  now: Date,
): Promise<number> {
  const [books, pendings] = await Promise.all([
    db.book.findMany({ where: { userId }, select: { id: true, byteSize: true, coverByteSize: true } }),
    db.pendingUpload.findMany({
      where: { userId, expiresAt: { gt: now } },
      select: { declaredSize: true, expiresAt: true },
    }),
  ]);
  const sized = books.map((b) => (b.id === bookId ? { byteSize: b.byteSize } : b));
  return computeUsedBytes(sized, pendings, now);
}

/**
 * Store a cover for an owned book and point the book at it (D112). Used by custom uploads and
 * by EPUB extraction at finalize, so both count toward the quota the same way.
 *
 * Order: quota pre-check → put new object → transaction (lock the user row, re-check the book
 * and quota, save the key) → delete the previous cover. If the book or the account disappeared
 * while the object was being written, the new object is deleted, so nothing is orphaned.
 */
export async function saveCover(userId: string, bookId: string, image: CoverImage): Promise<void> {
  const size = image.bytes.byteLength;
  const before = await usedBytesExcludingCover(prisma, userId, bookId, new Date());
  if (before + size > USER_QUOTA_BYTES) {throw quotaExceeded();}

  const key = coverStorageKey(userId, bookId, image.ext);
  // Every cover gets a new name, so browsers may keep it for good
  await putObject(key, image.bytes, image.mime, "private, max-age=31536000, immutable");

  let previousKey: string | null;
  try {
    previousKey = await prisma.$transaction(async (tx) => {
      // Same per-user lock as upload-request: quota checks and cover swaps for one user run one at a time.
      const locked = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "User" WHERE id = ${userId}::uuid FOR UPDATE`;
      if (locked.length === 0) {throw bookNotFound();}
      const book = await tx.book.findFirst({ where: { id: bookId, userId }, select: { coverStorageKey: true } });
      if (!book) {throw bookNotFound();}
      const used = await usedBytesExcludingCover(tx, userId, bookId, new Date());
      if (used + size > USER_QUOTA_BYTES) {throw quotaExceeded();}
      await tx.book.update({
        where: { id: bookId },
        data: { coverStorageKey: key, coverByteSize: size },
      });
      return book.coverStorageKey;
    });
  } catch (error) {
    await deleteObjectOrQueue(key);
    throw error;
  }

  if (previousKey && previousKey !== key) {await deleteObjectOrQueue(previousKey);}
}

/** Back to the typographic cover. Removing a missing cover is a no-op (safe to retry). */
export async function removeCover(userId: string, bookId: string): Promise<void> {
  const previousKey = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId}::uuid FOR UPDATE`;
    const book = await tx.book.findFirst({ where: { id: bookId, userId }, select: { coverStorageKey: true } });
    if (!book) {throw bookNotFound();}
    if (!book.coverStorageKey) {return null;}
    await tx.book.update({ where: { id: bookId }, data: { coverStorageKey: null, coverByteSize: 0 } });
    return book.coverStorageKey;
  });
  if (previousKey) {await deleteObjectOrQueue(previousKey);}
}
