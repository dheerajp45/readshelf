import { randomUUID } from "node:crypto";
import { prisma } from "../db.js";
import { AppError } from "../errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { copyObject, getObjectBytes, headObjectSize } from "../storage.js";
import { deleteObjectOrQueue, queueObjectDelete } from "./books.js";
import { ExtractError } from "./extract/errors.js";
import { detectFormat } from "./extract/magic.js";
import { ExtractBusyError, extractBook } from "./extract/run.js";
import type { ExtractedBook } from "./extract/run.js";
import {
  ACCOUNT_RESWEEP_DELAY_MS,
  FORMAT_MIME,
  MAX_FILE_BYTES,
  titleFromFileName,
} from "./limits.js";

const finalizedSelect = {
  id: true,
  title: true,
  author: true,
  format: true,
  byteSize: true,
  totalPages: true,
  totalChars: true,
  paperPages: true,
  createdAt: true,
  updatedAt: true,
  coverStorageKey: true,
} as const;

type FinalizedBook = Prisma.BookGetPayload<{ select: typeof finalizedSelect }>;
type Finalized = { book: FinalizedBook; cover: ExtractedBook["cover"]; created: boolean };

const notFound = () =>
  new AppError(404, "UPLOAD_NOT_FOUND", "This upload doesn't exist or was already finished.");
const busy = () =>
  new AppError(503, "UPLOAD_BUSY", "Readshelf is busy checking other books. Try again in a moment.");

/** One book in memory at a time: a 50 MB file is a tenth of the free server's memory. */
const MAX_WAITING = 4;
let queue: Promise<unknown> = Promise.resolve();
let waiting = 0;

async function oneAtATime<T>(job: () => Promise<T>): Promise<T> {
  if (waiting >= MAX_WAITING) {throw busy();}
  waiting += 1;
  const run = queue.then(job, job);
  queue = run.catch(() => undefined);
  try {
    return await run;
  } finally {
    waiting -= 1;
  }
}

/**
 * Turn an uploaded file into a book (D034, D035, D084, D088, D120).
 *
 * The upload link still works for a few minutes after this, so the file is first copied to a new
 * private key and only the copy is checked and kept. The holding file is deleted once the link is dead.
 */
export async function finalizeUpload(userId: string, uploadId: string): Promise<Finalized> {
  // A repeated request (lost answer, double click) gets the same book back
  const done = await findFinalized(userId, uploadId);
  if (done) {return done;}
  return oneAtATime(async () => (await findFinalized(userId, uploadId)) ?? finalizeNow(userId, uploadId));
}

/** Forget an upload that won't be finished. Cancelling a missing one is fine (safe to retry). */
export async function cancelUpload(userId: string, uploadId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const pending = await tx.pendingUpload.findFirst({ where: { id: uploadId, userId } });
    if (!pending) {return;}
    await tx.pendingUpload.deleteMany({ where: { id: pending.id } });
    await queueObjectDelete(pending.storageKey, uploadLinkDeadAt(pending.createdAt), tx);
  });
}

function uploadLinkDeadAt(createdAt: Date): Date {
  return new Date(createdAt.getTime() + ACCOUNT_RESWEEP_DELAY_MS);
}

async function findFinalized(userId: string, uploadId: string): Promise<Finalized | null> {
  const book = await prisma.book.findFirst({ where: { uploadId, userId }, select: finalizedSelect });
  return book && { book, cover: null, created: false };
}

async function finalizeNow(userId: string, uploadId: string): Promise<Finalized> {
  const pending = await prisma.pendingUpload.findFirst({ where: { id: uploadId, userId } });
  if (!pending) {throw notFound();}

  const linkDeadAt = uploadLinkDeadAt(pending.createdAt);
  const refuse = async (status: number, code: string, message: string): Promise<never> => {
    await prisma.$transaction(async (tx) => {
      await tx.pendingUpload.deleteMany({ where: { id: pending.id } });
      await queueObjectDelete(pending.storageKey, linkDeadAt, tx);
    });
    throw new AppError(status, code, message);
  };

  if (pending.expiresAt.getTime() <= Date.now()) {
    return refuse(410, "UPLOAD_EXPIRED", "This upload took too long. Please try again.");
  }
  if ((await headObjectSize(pending.storageKey)) === null) {
    throw new AppError(400, "UPLOAD_MISSING_FILE", "The file hasn't arrived in storage yet.");
  }

  const storageKey = `users/${userId}/books/${randomUUID()}.${pending.format}`;
  await copyObject(pending.storageKey, storageKey);
  try {
    const size = (await headObjectSize(storageKey)) ?? 0;
    if (size > pending.declaredSize || size > MAX_FILE_BYTES) {
      return await refuse(413, "FILE_TOO_LARGE", "The uploaded file is bigger than allowed (50 MB).");
    }
    const bytes = await getObjectBytes(storageKey);
    if (detectFormat(bytes) !== pending.format) {
      return await refuse(415, "UNSUPPORTED_FORMAT", "This file isn't a real PDF or EPUB.");
    }

    let extracted: ExtractedBook;
    try {
      extracted = await extractBook(pending.format, bytes);
    } catch (error) {
      if (error instanceof ExtractBusyError) {throw busy();}
      if (error instanceof ExtractError) {
        return await refuse(error.reason === "UNSUPPORTED_FORMAT" ? 415 : 422, error.reason, error.message);
      }
      throw error;
    }

    // One transaction: the pending row is used up exactly once
    const book = await prisma.$transaction(async (tx) => {
      const consumed = await tx.pendingUpload.deleteMany({ where: { id: pending.id, userId } });
      if (consumed.count === 0) {throw notFound();}
      await queueObjectDelete(pending.storageKey, linkDeadAt, tx);
      return tx.book.create({
        data: {
          userId,
          uploadId: pending.id,
          format: pending.format,
          storageKey,
          byteSize: size,
          mimeType: FORMAT_MIME[pending.format],
          title: extracted.title ?? titleFromFileName(pending.fileName),
          author: extracted.author,
          totalPages: extracted.totalPages ?? null,
          spineCharCounts: extracted.spineCharCounts ?? [],
          totalChars: extracted.totalChars ?? null,
          rightsAcknowledgedAt: pending.rightsAcknowledgedAt,
        },
        select: finalizedSelect,
      });
    });
    return { book, cover: extracted.cover ?? null, created: true };
  } catch (error) {
    await deleteObjectOrQueue(storageKey);
    throw error;
  }
}
