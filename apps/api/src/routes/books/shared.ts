import { z } from "zod";
import { prisma } from "../../db.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { AppError } from "../../errors.js";
import { isPdfPosition, isEpubPosition } from "../../services/progress.js";
import type { EpubPosition, PdfPosition, ProgressPosition } from "../../services/progress.js";
import { isStorageConfigured } from "../../storage.js";

/** Fields the library UI needs. Never expose storage keys. */
export const bookSelect = {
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
} as const;

/** Extra fields the reader needs (spine lengths for EPUB %). */
export const bookReaderSelect = {
  ...bookSelect,
  spineCharCounts: true,
} as const;

/** The progress shape every progress response returns. */
export const progressSelect = {
  currentPosition: true,
  furthestPosition: true,
  percentComplete: true,
  lastDeviceId: true,
  syncVersion: true,
  updatedAt: true,
} as const;

/** Reader-side book fields used by progress and offline-log writes. */
export const bookProgressSelect = {
  id: true,
  format: true,
  totalPages: true,
  totalChars: true,
  spineCharCounts: true,
  paperPages: true,
} as const;

export const pdfPositionSchema = z.object({ page: z.number().int().positive() });
export const epubPositionSchema = z.object({
  spineIndex: z.number().int().nonnegative(),
  charOffset: z.number().int().nonnegative(),
  cfi: z.string().max(2000).optional(),
});

/** Serialize writes per user, so a read-then-write can't race another tab or device. */
export async function lockUser(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId}::uuid FOR UPDATE`;
}

/** Route params must be a single UUID; anything else is simply "not found". */
export function idParam(
  value: string | Array<string> | undefined,
  notFound: { code: string; message: string } = {
    code: "BOOK_NOT_FOUND",
    message: "This book isn't in your library.",
  },
): string {
  if (typeof value !== "string" || !z.uuid().safeParse(value).success) {
    throw new AppError(404, notFound.code, notFound.message);
  }
  return value;
}

export async function findOwnedBook<S extends Prisma.BookSelect>(
  userId: string,
  bookId: string,
  select: S = bookSelect as S,
): Promise<Prisma.BookGetPayload<{ select: S }>> {
  idParam(bookId);
  // Always scope by userId — another user's id must look exactly like "not found" (anti-IDOR)
  const book = await prisma.book.findFirst({ where: { id: bookId, userId }, select });
  if (!book) {throw new AppError(404, "BOOK_NOT_FOUND", "This book isn't in your library.");}
  return book;
}

export function asPosition(value: unknown): ProgressPosition {
  const parsed = z.union([pdfPositionSchema, epubPositionSchema]).safeParse(value);
  if (!parsed.success) {
    throw new AppError(500, "CORRUPT_PROGRESS", "Stored progress is invalid. Try Save progress again.");
  }
  return parsed.data;
}

export function normalizePosition(
  format: "pdf" | "epub",
  position: PdfPosition | EpubPosition,
  totalPages: number | null,
): ProgressPosition {
  if (format === "pdf") {
    if (!isPdfPosition(position)) {
      throw new AppError(400, "VALIDATION_ERROR", "PDF progress needs a page number.");
    }
    if (totalPages && position.page > totalPages) {
      throw new AppError(400, "VALIDATION_ERROR", `Page must be between 1 and ${totalPages}.`);
    }
    return { page: position.page };
  }
  if (!isEpubPosition(position)) {
    throw new AppError(400, "VALIDATION_ERROR", "EPUB progress needs a spine position.");
  }
  return {
    spineIndex: position.spineIndex,
    charOffset: position.charOffset,
    ...(position.cfi ? { cfi: position.cfi } : {}),
  };
}

export function ensureStorage() {
  if (!isStorageConfigured()) {
    throw new AppError(
      503,
      "STORAGE_NOT_CONFIGURED",
      "File storage isn't set up yet, so uploads are off for now.",
    );
  }
}
