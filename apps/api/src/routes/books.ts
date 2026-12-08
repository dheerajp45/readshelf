import { randomUUID } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { AppError } from "../errors.js";
import { idempotencyKeyOf, withIdempotency } from "../middleware/idempotency.js";
import { currentUser, requireSession, requireVerifiedEmail } from "../middleware/session.js";
import { mutationLimiter, uploadLimiter } from "../middleware/rate-limit.js";
import { deleteBook, deleteObjectOrQueue } from "../services/books.js";
import { epubPercentToPosition, isBehind } from "../services/epub-position.js";
import { recordEvent } from "../services/events.js";
import { extractEpub } from "../services/extract/epub.js";
import { ExtractError } from "../services/extract/errors.js";
import { detectFormat } from "../services/extract/magic.js";
import { extractPdf } from "../services/extract/pdf.js";
import {
  DOWNLOAD_URL_TTL_SECONDS,
  FORMAT_MIME,
  MAX_FILE_BYTES,
  PENDING_UPLOAD_TTL_MS,
  UPLOAD_URL_TTL_SECONDS,
  USER_QUOTA_BYTES,
  computeUsedBytes,
  formatFromFileName,
  titleFromFileName,
} from "../services/limits.js";
import { touchDevice } from "../services/devices.js";
import { applyProgressWrite, isEpubPosition, isPdfPosition, maxPosition, percentFromFurthest } from '../services/progress.js';
import type { EpubPosition, PdfPosition, ProgressPosition } from '../services/progress.js';
import { nextSyncVersion } from "../services/sync.js";
import {
  getObjectBytes,
  headObjectSize,
  isStorageConfigured,
  presignDownload,
  presignUpload,
} from "../storage.js";

export const booksRouter = Router();
booksRouter.use(requireSession);

/** Fields the library UI needs. Never expose storage keys. */
const bookSelect = {
  id: true,
  title: true,
  author: true,
  format: true,
  byteSize: true,
  totalPages: true,
  totalChars: true,
  createdAt: true,
  updatedAt: true,
} as const;

/** Extra fields the reader needs (spine lengths for EPUB %). */
const bookReaderSelect = {
  ...bookSelect,
  spineCharCounts: true,
} as const;

// ---------- GET /books — the library ----------

booksRouter.get("/", async (req, res) => {
  const user = currentUser(req);
  const rows = await prisma.book.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    select: {
      ...bookSelect,
      progress: { select: { percentComplete: true } },
    },
  });
  const books = rows.map(({ progress, ...book }) => ({
    ...book,
    percentComplete: progress?.percentComplete ?? 0,
  }));
  res.json({ books });
});

// ---------- GET /books/:id ----------

booksRouter.get("/:id", async (req, res) => {
  const user = currentUser(req);
  const book = await findOwnedBook(user.id, idParam(req.params.id), bookReaderSelect);
  res.json({ book });
});

// ---------- POST /books/upload-request — step 1 of upload (D030, D088) ----------

const uploadRequestBody = z.object({
  fileName: z.string().trim().min(1).max(255),
  size: z.number().int().positive(),
  rightsAcknowledged: z.literal(true, {
    error: "Confirm you have the right to store this file.",
  }),
});

booksRouter.post("/upload-request", uploadLimiter, requireVerifiedEmail, async (req, res) => {
  const user = currentUser(req);
  const body = uploadRequestBody.parse(req.body);
  ensureStorage();

  const format = formatFromFileName(body.fileName);
  if (!format) {
    throw new AppError(415, "UNSUPPORTED_FORMAT", "Only PDF and EPUB files can be uploaded.");
  }
  if (body.size > MAX_FILE_BYTES) {
    throw new AppError(413, "FILE_TOO_LARGE", "Files can be at most 50 MB.");
  }

  const storageKey = `users/${user.id}/books/${randomUUID()}.${format}`;
  const now = new Date();

  // Lock this user's row so two parallel requests can't both pass the quota check (D088).
  const pending = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id}::uuid FOR UPDATE`;

    const [books, pendings] = await Promise.all([
      tx.book.findMany({ where: { userId: user.id }, select: { byteSize: true } }),
      tx.pendingUpload.findMany({
        where: { userId: user.id, expiresAt: { gt: now } },
        select: { declaredSize: true, expiresAt: true },
      }),
    ]);
    const used = computeUsedBytes(books, pendings, now);
    if (used + body.size > USER_QUOTA_BYTES) {
      throw new AppError(
        409,
        "QUOTA_EXCEEDED",
        "This file would go over your 250 MB library limit. Delete a book to make room.",
      );
    }

    return tx.pendingUpload.create({
      data: {
        userId: user.id,
        storageKey,
        format,
        declaredSize: body.size,
        fileName: body.fileName,
        rightsAcknowledgedAt: now,
        expiresAt: new Date(now.getTime() + PENDING_UPLOAD_TTL_MS),
      },
    });
  });

  const contentType = FORMAT_MIME[format];
  const uploadUrl = await presignUpload(storageKey, contentType, body.size, UPLOAD_URL_TTL_SECONDS);

  res.status(201).json({
    uploadId: pending.id,
    uploadUrl,
    method: "PUT",
    headers: { "Content-Type": contentType },
    expiresAt: pending.expiresAt,
  });
});

// ---------- POST /books/finalize — step 3 of upload (D034, D035, D084, D088) ----------

const finalizeBody = z.object({ uploadId: z.uuid() });

booksRouter.post("/finalize", uploadLimiter, requireVerifiedEmail, async (req, res) => {
  const user = currentUser(req);
  const { uploadId } = finalizeBody.parse(req.body);
  ensureStorage();

  const pending = await prisma.pendingUpload.findFirst({ where: { id: uploadId, userId: user.id } });
  if (!pending) {
    throw new AppError(404, "UPLOAD_NOT_FOUND", "This upload doesn't exist or was already finished.");
  }

  // Throw away the pending row + object and answer with a clear reason
  const reject = async (status: number, code: string, message: string): Promise<never> => {
    await deleteObjectOrQueue(pending.storageKey);
    await prisma.pendingUpload.deleteMany({ where: { id: pending.id } });
    throw new AppError(status, code, message);
  };

  if (pending.expiresAt.getTime() <= Date.now()) {
    await reject(410, "UPLOAD_EXPIRED", "This upload took too long. Please try again.");
  }

  const size = await headObjectSize(pending.storageKey);
  if (size === null) {
    throw new AppError(400, "UPLOAD_MISSING_FILE", "The file hasn't arrived in storage yet.");
  }
  if (size > pending.declaredSize || size > MAX_FILE_BYTES) {
    await reject(413, "FILE_TOO_LARGE", "The uploaded file is bigger than allowed (50 MB).");
  }

  const bytes = await getObjectBytes(pending.storageKey);
  const realFormat = detectFormat(bytes);
  if (realFormat !== pending.format) {
    await reject(415, "UNSUPPORTED_FORMAT", "This file isn't a real PDF or EPUB.");
  }

  let extracted: {
    title: string | null;
    author: string | null;
    totalPages?: number;
    spineCharCounts?: Array<number>;
    totalChars?: number;
  };
  try {
    extracted = pending.format === "pdf" ? await extractPdf(bytes) : extractEpub(bytes);
  } catch (error) {
    if (error instanceof ExtractError) {
      const status = error.reason === "FILE_ENCRYPTED" ? 422 : error.reason === "UNSUPPORTED_FORMAT" ? 415 : 422;
      return reject(status, error.reason, error.message);
    }
    throw error;
  }

  // One transaction: the pending row is consumed exactly once, even if finalize is double-sent
  const book = await prisma.$transaction(async (tx) => {
    const consumed = await tx.pendingUpload.deleteMany({ where: { id: pending.id, userId: user.id } });
    if (consumed.count === 0) {
      throw new AppError(409, "UPLOAD_ALREADY_FINALIZED", "This upload was already added to your library.");
    }
    return tx.book.create({
      data: {
        userId: user.id,
        format: pending.format,
        storageKey: pending.storageKey,
        byteSize: size ?? pending.declaredSize,
        mimeType: FORMAT_MIME[pending.format],
        title: extracted.title ?? titleFromFileName(pending.fileName),
        author: extracted.author,
        totalPages: extracted.totalPages ?? null,
        spineCharCounts: extracted.spineCharCounts ?? [],
        totalChars: extracted.totalChars ?? null,
        rightsAcknowledgedAt: pending.rightsAcknowledgedAt,
      },
      select: bookSelect,
    });
  });

  res.status(201).json({ book });
});

// ---------- PATCH /books/:id/showcase — per-book opt-in (D095) ----------

booksRouter.patch("/:id/showcase", mutationLimiter, async (req, res) => {
  const user = currentUser(req);
  const body = z.object({ visible: z.boolean() }).parse(req.body);
  const existing = await findOwnedBook(user.id, idParam(req.params.id));

  const book = await prisma.book.update({
    where: { id: existing.id },
    data: { showcaseVisible: body.visible },
    select: {
      id: true,
      title: true,
      author: true,
      format: true,
      showcaseVisible: true,
      progress: { select: { percentComplete: true } },
    },
  });

  res.json({
    book: {
      id: book.id,
      title: book.title,
      author: book.author,
      format: book.format,
      showcaseVisible: book.showcaseVisible,
      percentComplete: book.progress?.percentComplete ?? 0,
    },
  });
});

// ---------- PATCH /books/:id — edit title / author (D033) ----------

const patchBody = z
  .object({
    title: z.string().trim().min(1, "Title can't be empty.").max(300).optional(),
    author: z.string().trim().max(300).nullable().optional(),
  })
  .refine((v) => v.title !== undefined || v.author !== undefined, "Nothing to change.");

booksRouter.patch("/:id", mutationLimiter, async (req, res) => {
  const user = currentUser(req);
  const body = patchBody.parse(req.body);
  const existing = await findOwnedBook(user.id, idParam(req.params.id));

  const book = await prisma.book.update({
    where: { id: existing.id },
    data: {
      ...(body.title !== undefined && { title: body.title }),
      ...(body.author !== undefined && { author: body.author || null }),
    },
    select: bookSelect,
  });
  res.json({ book });
});

// ---------- DELETE /books/:id (D032) ----------

booksRouter.delete("/:id", mutationLimiter, async (req, res) => {
  const user = currentUser(req);
  const deleted = await deleteBook(user.id, idParam(req.params.id));
  if (!deleted) {throw new AppError(404, "BOOK_NOT_FOUND", "This book isn't in your library.");}
  res.status(204).end();
});

// ---------- GET /books/:id/file-url — short-lived download link (D085) ----------

booksRouter.get("/:id/file-url", async (req, res) => {
  const user = currentUser(req);
  ensureStorage();
  const book = await prisma.book.findFirst({
    where: { id: idParam(req.params.id), userId: user.id },
    select: { storageKey: true, byteSize: true, format: true },
  });
  if (!book) {throw new AppError(404, "BOOK_NOT_FOUND", "This book isn't in your library.");}

  const url = await presignDownload(book.storageKey, DOWNLOAD_URL_TTL_SECONDS);
  res.json({
    url,
    format: book.format,
    byteSize: book.byteSize,
    expiresAt: new Date(Date.now() + DOWNLOAD_URL_TTL_SECONDS * 1000),
  });
});

// ---------- GET /books/:id/progress ----------

booksRouter.get("/:id/progress", async (req, res) => {
  const user = currentUser(req);
  const bookId = idParam(req.params.id);
  await findOwnedBook(user.id, bookId);

  const row = await prisma.readingProgress.findUnique({
    where: { userId_bookId: { userId: user.id, bookId } },
    select: {
      currentPosition: true,
      furthestPosition: true,
      percentComplete: true,
      lastDeviceId: true,
      syncVersion: true,
      updatedAt: true,
    },
  });

  res.json({
    progress: row
      ? {
          currentPosition: row.currentPosition,
          furthestPosition: row.furthestPosition,
          percentComplete: row.percentComplete,
          lastDeviceId: row.lastDeviceId,
          syncVersion: row.syncVersion,
          updatedAt: row.updatedAt,
        }
      : null,
  });
});

// ---------- PUT /books/:id/progress — auto or intentional (D022, D050) ----------

const pdfPositionSchema = z.object({ page: z.number().int().positive() });
const epubPositionSchema = z.object({
  spineIndex: z.number().int().nonnegative(),
  charOffset: z.number().int().nonnegative(),
  cfi: z.string().max(2000).optional(),
});
const putProgressBody = z.object({
  position: z.union([pdfPositionSchema, epubPositionSchema]),
  /** true = Save button / TOC jump (may move current backward). false/omitted = auto-save. */
  intentional: z.boolean().optional().default(false),
  /**
   * When false, auto-save updates continue-here but not library % (Skim mode, D102).
   * Ignored when intentional=true (Save / Log always may raise furthest).
   */
  raiseFurthest: z.boolean().optional().default(true),
});

booksRouter.put("/:id/progress", mutationLimiter, async (req, res) => {
  const user = currentUser(req);
  const bookId = idParam(req.params.id);
  const body = putProgressBody.parse(req.body);

  const book = await prisma.book.findFirst({
    where: { id: bookId, userId: user.id },
    select: {
      id: true,
      format: true,
      totalPages: true,
      totalChars: true,
      spineCharCounts: true,
    },
  });
  if (!book) {throw new AppError(404, "BOOK_NOT_FOUND", "This book isn't in your library.");}

  const incoming = normalizePosition(book.format, body.position, book.totalPages);

  const existing = await prisma.readingProgress.findUnique({
    where: { userId_bookId: { userId: user.id, bookId } },
  });

  const existingCurrent = existing ? asPosition(existing.currentPosition) : null;
  const existingFurthest = existing ? asPosition(existing.furthestPosition) : null;

  const { current, furthest, skippedCurrent } = applyProgressWrite({
    incoming,
    intentional: body.intentional,
    existingCurrent,
    existingFurthest,
    raiseFurthest: body.intentional ? true : body.raiseFurthest,
  });

  const percentComplete = percentFromFurthest({
    furthest,
    totalPages: book.totalPages,
    spineCharCounts: book.spineCharCounts,
    totalChars: book.totalChars,
  });

  const deviceId = await touchDevice(user.id, req.deviceId);

  const row = await prisma.$transaction(async (tx) => {
    const syncVersion = await nextSyncVersion(tx, user.id);
    const saved = await tx.readingProgress.upsert({
      where: { userId_bookId: { userId: user.id, bookId } },
      create: {
        userId: user.id,
        bookId,
        currentPosition: current,
        furthestPosition: furthest,
        percentComplete,
        lastDeviceId: deviceId,
        syncVersion,
      },
      update: {
        currentPosition: current,
        furthestPosition: furthest,
        percentComplete,
        lastDeviceId: deviceId,
        syncVersion,
      },
      select: {
        currentPosition: true,
        furthestPosition: true,
        percentComplete: true,
        lastDeviceId: true,
        syncVersion: true,
        updatedAt: true,
      },
    });
    // Meaningful saves only (D044) — Save button / flush with intentional, not every page tick
    if (body.intentional) {
      await recordEvent(
        {
          userId: user.id,
          bookId,
          type: "progress.updated",
          payload: { source: "intentional", percentComplete },
          deviceId,
        },
        tx,
      );
    }
    return saved;
  });

  res.json({
    progress: {
      currentPosition: row.currentPosition,
      furthestPosition: row.furthestPosition,
      percentComplete: row.percentComplete,
      lastDeviceId: row.lastDeviceId,
      syncVersion: row.syncVersion,
      updatedAt: row.updatedAt,
    },
    /** true = auto-save was behind/equal so continue-here did not move (D050) */
    skippedCurrent,
  });
});

// ---------- POST /books/:id/offline-log — paper / real-life reading (D021, D091) ----------

const offlineLogBody = z.object({
  page: z.number().int().positive().optional(),
  percent: z.number().min(0).max(100).optional(),
  minutes: z.number().int().positive().max(24 * 60).optional().nullable(),
  note: z.string().trim().max(1000).optional().nullable(),
  loggedAt: z.string().datetime().optional(),
  moveCurrentBack: z.boolean().optional().default(false),
});

booksRouter.post("/:id/offline-log", mutationLimiter, withIdempotency, async (req, res) => {
  const user = currentUser(req);
  const bookId = idParam(req.params.id);
  const body = offlineLogBody.parse(req.body);

  const book = await prisma.book.findFirst({
    where: { id: bookId, userId: user.id },
    select: {
      id: true,
      format: true,
      totalPages: true,
      totalChars: true,
      spineCharCounts: true,
    },
  });
  if (!book) {throw new AppError(404, "BOOK_NOT_FOUND", "This book isn't in your library.");}

  let loggedPosition: ProgressPosition;
  if (book.format === "pdf") {
    if (body.page === null || body.page === undefined) {
      throw new AppError(400, "VALIDATION_ERROR", "PDF logs need a page number.");
    }
    if (book.totalPages && body.page > book.totalPages) {
      throw new AppError(400, "VALIDATION_ERROR", `Page must be between 1 and ${book.totalPages}.`);
    }
    loggedPosition = { page: body.page };
  } else {
    if (body.percent === null || body.percent === undefined) {
      throw new AppError(400, "VALIDATION_ERROR", "EPUB logs need an overall percent.");
    }
    loggedPosition = epubPercentToPosition(body.percent, book.spineCharCounts, book.totalChars);
  }

  const loggedAt = body.loggedAt ? new Date(body.loggedAt) : new Date();
  const existing = await prisma.readingProgress.findUnique({
    where: { userId_bookId: { userId: user.id, bookId } },
  });
  const existingCurrent = existing ? asPosition(existing.currentPosition) : null;
  const existingFurthest = existing ? asPosition(existing.furthestPosition) : null;

  const behind = existingCurrent ? isBehind(loggedPosition, existingCurrent) : false;
  const moveCurrent = !behind || body.moveCurrentBack;

  const result = await prisma.$transaction(async (tx) => {
    const log = await tx.offlineLog.create({
      data: {
        userId: user.id,
        bookId,
        position: loggedPosition,
        loggedAt,
        minutes: body.minutes ?? null,
        note: body.note || null,
      },
      select: {
        id: true,
        position: true,
        loggedAt: true,
        minutes: true,
        note: true,
        createdAt: true,
      },
    });

    const furthest = existingFurthest ? maxPosition(existingFurthest, loggedPosition) : loggedPosition;
    let current = existingCurrent ?? loggedPosition;
    if (moveCurrent) {current = loggedPosition;}
    else if (!existingCurrent) {current = loggedPosition;}

    const percentComplete = percentFromFurthest({
      furthest,
      totalPages: book.totalPages,
      spineCharCounts: book.spineCharCounts,
      totalChars: book.totalChars,
    });

    const syncVersion = await nextSyncVersion(tx, user.id);
    const deviceId = await touchDevice(user.id, req.deviceId);
    const progress = await tx.readingProgress.upsert({
      where: { userId_bookId: { userId: user.id, bookId } },
      create: {
        userId: user.id,
        bookId,
        currentPosition: current,
        furthestPosition: furthest,
        percentComplete,
        lastDeviceId: moveCurrent ? deviceId : null,
        syncVersion,
      },
      update: {
        currentPosition: current,
        furthestPosition: furthest,
        percentComplete,
        ...(moveCurrent ? { lastDeviceId: deviceId } : {}),
        syncVersion,
      },
      select: {
        currentPosition: true,
        furthestPosition: true,
        percentComplete: true,
        lastDeviceId: true,
        syncVersion: true,
        updatedAt: true,
      },
    });

    await recordEvent(
      {
        userId: user.id,
        bookId,
        deviceId,
        type: "offline_log.created",
        payload: {
          offlineLogId: log.id,
          movedCurrent: moveCurrent,
          behind,
        },
        idempotencyKey: idempotencyKeyOf(req),
      },
      tx,
    );
    if (moveCurrent) {
      await recordEvent(
        {
          userId: user.id,
          bookId,
          deviceId,
          type: "progress.updated",
          payload: { source: "offline_log", percentComplete },
          idempotencyKey: idempotencyKeyOf(req),
        },
        tx,
      );
    }

    return { log, progress, behind, moveCurrent };
  });

  res.status(201).json({
    offlineLog: result.log,
    progress: result.progress,
    behind: result.behind,
    movedCurrent: result.moveCurrent,
  });
});

// ---------- Reading sessions (D047) ----------

booksRouter.post("/:id/sessions", mutationLimiter, withIdempotency, async (req, res) => {
  const user = currentUser(req);
  const bookId = idParam(req.params.id);
  await findOwnedBook(user.id, bookId);

  const session = await prisma.$transaction(async (tx) => {
    const row = await tx.readingSession.create({
      data: { userId: user.id, bookId },
      select: { id: true, bookId: true, startedAt: true },
    });
    await recordEvent(
      {
        userId: user.id,
        bookId,
        type: "session.started",
        payload: { sessionId: row.id },
        idempotencyKey: idempotencyKeyOf(req),
      },
      tx,
    );
    return row;
  });

  res.status(201).json({ session });
});

booksRouter.post("/:id/sessions/:sessionId/end", mutationLimiter, withIdempotency, async (req, res) => {
  const user = currentUser(req);
  const bookId = idParam(req.params.id);
  const sessionId = idParam(req.params.sessionId);
  await findOwnedBook(user.id, bookId);

  const existing = await prisma.readingSession.findFirst({
    where: { id: sessionId, userId: user.id, bookId, endedAt: null },
  });
  if (!existing) {
    throw new AppError(404, "SESSION_NOT_FOUND", "That reading session wasn't found or already ended.");
  }

  const endedAt = new Date();
  const durationSeconds = Math.max(0, Math.round((endedAt.getTime() - existing.startedAt.getTime()) / 1000));

  const session = await prisma.$transaction(async (tx) => {
    const row = await tx.readingSession.update({
      where: { id: sessionId },
      data: { endedAt, durationSeconds },
      select: { id: true, bookId: true, startedAt: true, endedAt: true, durationSeconds: true },
    });
    await recordEvent(
      {
        userId: user.id,
        bookId,
        type: "session.ended",
        payload: { sessionId: row.id, durationSeconds },
        idempotencyKey: idempotencyKeyOf(req),
      },
      tx,
    );
    return row;
  });

  res.json({ session });
});

// ---------- helpers ----------

/** Route params must be a single UUID; anything else is simply "not found". */
function idParam(value: string | Array<string> | undefined): string {
  if (typeof value !== "string" || !z.uuid().safeParse(value).success) {
    throw new AppError(404, "BOOK_NOT_FOUND", "This book isn't in your library.");
  }
  return value;
}

async function findOwnedBook<S extends typeof bookSelect | typeof bookReaderSelect>(
  userId: string,
  bookId: string,
  select: S = bookSelect as S,
) {
  idParam(bookId);
  // Always scope by userId — another user's id must look exactly like "not found" (anti-IDOR)
  const book = await prisma.book.findFirst({ where: { id: bookId, userId }, select });
  if (!book) {throw new AppError(404, "BOOK_NOT_FOUND", "This book isn't in your library.");}
  return book;
}

function asPosition(value: unknown): ProgressPosition {
  const parsed = z.union([pdfPositionSchema, epubPositionSchema]).safeParse(value);
  if (!parsed.success) {
    throw new AppError(500, "CORRUPT_PROGRESS", "Stored progress is invalid. Try Save progress again.");
  }
  return parsed.data;
}

function normalizePosition(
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

function ensureStorage() {
  if (!isStorageConfigured()) {
    throw new AppError(
      503,
      "STORAGE_NOT_CONFIGURED",
      "File storage isn't set up yet, so uploads are off for now.",
    );
  }
}
