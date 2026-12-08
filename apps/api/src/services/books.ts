import { prisma } from "../db.js";
import { deleteObject } from "../storage.js";

/**
 * Delete a storage object now; if that fails, remember it so the cleanup job retries (D088).
 * Never leaves a silent orphan.
 */
export async function deleteObjectOrQueue(storageKey: string): Promise<void> {
  try {
    await deleteObject(storageKey);
  } catch (error) {
    console.warn(`[storage] delete failed for ${storageKey}, queued for retry`, error);
    await prisma.pendingObjectDelete.upsert({
      where: { storageKey },
      create: { storageKey, lastError: errorMessage(error) },
      update: {},
    });
  }
}

/**
 * Delete one book: DB row first (annotations etc. cascade), then the file (D032).
 * Returns the deleted book's title (used by moderation records).
 */
export async function deleteBook(userId: string, bookId: string): Promise<{ title: string } | null> {
  const book = await prisma.book.findFirst({
    where: { id: bookId, userId },
    select: { id: true, title: true, storageKey: true, coverStorageKey: true },
  });
  if (!book) {return null;}

  await prisma.book.delete({ where: { id: book.id } });
  await deleteObjectOrQueue(book.storageKey);
  if (book.coverStorageKey) {await deleteObjectOrQueue(book.coverStorageKey);}
  return { title: book.title };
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

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message.slice(0, 500) : String(error).slice(0, 500);
}
