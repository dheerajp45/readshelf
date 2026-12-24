/* eslint-disable no-console -- cover failures must be logged without failing uploads */
import { randomUUID } from "node:crypto";
import express, { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import type { Prisma } from "../generated/prisma/client.js";
import { AppError } from "../errors.js";
import { idempotencyKeyOf, withIdempotency } from "../middleware/idempotency.js";
import { currentUser, requireSession, requireVerifiedEmail } from "../middleware/session.js";
import { mutationLimiter, uploadLimiter } from "../middleware/rate-limit.js";
import { deleteBook, deleteObjectOrQueue } from "../services/books.js";
import { removeCover, saveCover } from "../services/covers.js";
import { recordEvent } from "../services/events.js";
import { extractEpub } from "../services/extract/epub.js";
import { ExtractError } from "../services/extract/errors.js";
import { detectCoverImage, detectFormat } from "../services/extract/magic.js";
import { extractPdf } from "../services/extract/pdf.js";
import {
  DOWNLOAD_URL_TTL_SECONDS,
  FORMAT_MIME,
  MAX_COVER_BYTES,
  MAX_FILE_BYTES,
  PENDING_UPLOAD_TTL_MS,
  UPLOAD_URL_TTL_SECONDS,
  USER_QUOTA_BYTES,
  computeUsedBytes,
  formatFromFileName,
  titleFromFileName,
} from "../services/limits.js";
import { touchDevice } from "../services/devices.js";
import { applyProgressWrite, isEpubPosition, isPdfPosition, percentFromFurthest } from '../services/progress.js';
import type { EpubPosition, PdfPosition, ProgressPosition } from '../services/progress.js';
import {
  checkpointReadingSession,
  endReadingSession,
  startReadingSession,
} from "../services/reading-sessions.js";
import { nextSyncVersion } from "../services/sync.js";
import {
  NO_PREVIOUS_PLACE,
  offlineLogPosition,
  planOfflineLogProgress,
  resolveOfflineLoggedAt,
  samePlace,
  undoOfflineLog,
} from "../services/offline-log.js";
import type { PreviousPlace } from "../services/offline-log.js";
import { calendarDateInZone, normalizeTimeZone } from "../services/timezone.js";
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
  paperPages: true,
  createdAt: true,
  updatedAt: true,
} as const;

/** Extra fields the reader needs (spine lengths for EPUB %). */
const bookReaderSelect = {
  ...bookSelect,
  spineCharCounts: true,
} as const;

/** The progress shape every progress response returns. */
const progressSelect = {
  currentPosition: true,
  furthestPosition: true,
  percentComplete: true,
  lastDeviceId: true,
  syncVersion: true,
  updatedAt: true,
} as const;

/** Reader-side book fields used by progress and offline-log writes. */
const bookProgressSelect = {
  id: true,
  format: true,
  totalPages: true,
  totalChars: true,
  spineCharCounts: true,
  paperPages: true,
} as const;

// ---------- GET /books — the library ----------

booksRouter.get("/", async (req, res) => {
  const user = currentUser(req);
  const rows = await prisma.book.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    select: {
      ...bookSelect,
      coverStorageKey: true,
      progress: { select: { percentComplete: true, currentPosition: true, updatedAt: true } },
    },
  });
  const books = rows.map(({ progress, coverStorageKey, ...book }) => ({
    hasCover: Boolean(coverStorageKey),
    ...book,
    percentComplete: progress?.percentComplete ?? 0,
    currentPosition: progress?.currentPosition ?? null,
    progressUpdatedAt: progress?.updatedAt ?? null,
  }));
  res.json({ books });
});

// ---------- GET /books/:id ----------

booksRouter.get("/:id", async (req, res) => {
  const user = currentUser(req);
  const { coverStorageKey, ...book } = await findOwnedBook(user.id, idParam(req.params.id), { ...bookReaderSelect, coverStorageKey: true });
  res.json({ book: { ...book, hasCover: Boolean(coverStorageKey) } });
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
      tx.book.findMany({ where: { userId: user.id }, select: { byteSize: true, coverByteSize: true } }),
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
    cover?: { bytes: Uint8Array; ext: string; mime: string } | null;
  };
  try {
    extracted = pending.format === "pdf" ? await extractPdf(bytes) : extractEpub(bytes);
  } catch (error) {
    if (error instanceof ExtractError) {
      const status = error.reason === "UNSUPPORTED_FORMAT" ? 415 : 422;
      return reject(status, error.reason, error.message);
    }
    throw error;
  }

  // One transaction: the pending row is consumed exactly once, even if finalize is double-sent
  const book = await prisma.$transaction(async (tx) => {
    const consumed = await tx.pendingUpload.deleteMany({ where: { id: pending.id, userId: user.id } });
    if (consumed.count === 0) {
      return null;
    }
    return tx.book.create({
      data: {
        userId: user.id,
        format: pending.format,
        storageKey: pending.storageKey,
        byteSize: size,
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

  if (!book) {
    // The pending row is gone: either a double-sent finalize (the book exists) or the upload was
    // dropped meanwhile (expired, or the account was deleted). Only the latter leaves a stray object.
    const owner = await prisma.book.findFirst({ where: { storageKey: pending.storageKey }, select: { id: true } });
    if (!owner) {
      await deleteObjectOrQueue(pending.storageKey);
      throw new AppError(404, "UPLOAD_NOT_FOUND", "This upload doesn't exist or was already finished.");
    }
    throw new AppError(409, "UPLOAD_ALREADY_FINALIZED", "This upload was already added to your library.");
  }

  // Extracted EPUB covers go through the same path as uploaded ones: quota counted, and the
  // object is deleted again if the book or account vanished meanwhile (D112).
  let hasCover = false;
  if (extracted.cover) {
    try {
      await saveCover(user.id, book.id, extracted.cover);
      hasCover = true;
    } catch (error) {
      console.warn("[epub] cover not stored", error instanceof AppError ? error.code : error);
    }
  }
  res.status(201).json({ book: { ...book, hasCover } });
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

booksRouter.get("/:id/cover-url", async (req, res) => {
  const user = currentUser(req);
  const book = await findOwnedBook(user.id, idParam(req.params.id), { coverStorageKey: true });
  if (!book.coverStorageKey) {throw new AppError(404, "NO_COVER", "This book has no cover.");}
  ensureStorage();
  const url = await presignDownload(book.coverStorageKey, DOWNLOAD_URL_TTL_SECONDS);
  res.json({ url, expiresAt: new Date(Date.now() + DOWNLOAD_URL_TTL_SECONDS * 1000) });
});

// ---------- PUT /books/:id/cover — custom cover upload (D112) ----------
// Small enough (≤ 2 MB) to send as the raw request body through the web origin (D080), so there's
// no presigned PUT, no bucket CORS and no pending row. The type is sniffed from the bytes.

const readCoverBody: express.RequestHandler = (req, res, next) => {
  const declared = Number(req.get("content-length") ?? 0);
  if (declared > MAX_COVER_BYTES) {
    next(coverTooLarge());
    return;
  }
  express.raw({ type: () => true, limit: MAX_COVER_BYTES })(req, res, (error?: unknown) => {
    if (typeof error === "object" && error !== null && "type" in error && error.type === "entity.too.large") {
      next(coverTooLarge());
      return;
    }
    next(error);
  });
};

booksRouter.put("/:id/cover", uploadLimiter, requireVerifiedEmail, readCoverBody, async (req, res) => {
  const user = currentUser(req);
  const bookId = idParam(req.params.id);
  await findOwnedBook(user.id, bookId, { id: true });
  ensureStorage();

  const bytes: unknown = req.body;
  if (!Buffer.isBuffer(bytes) || bytes.length === 0) {
    throw new AppError(400, "COVER_MISSING", "Choose an image to use as the cover.");
  }
  if (bytes.length > MAX_COVER_BYTES) {throw coverTooLarge();}
  const type = detectCoverImage(bytes);
  if (!type) {
    throw new AppError(415, "UNSUPPORTED_IMAGE", "Covers must be a JPG, PNG or WebP image.");
  }

  await saveCover(user.id, bookId, { bytes: new Uint8Array(bytes), ...type });
  const book = await findOwnedBook(user.id, bookId, bookSelect);
  res.json({ book: { ...book, hasCover: true } });
});

// ---------- DELETE /books/:id/cover — back to the typographic cover (D112) ----------

booksRouter.delete("/:id/cover", mutationLimiter, async (req, res) => {
  const user = currentUser(req);
  await removeCover(user.id, idParam(req.params.id));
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
    select: progressSelect,
  });

  res.json({ progress: row });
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
   * Intentional Save sets furthest to the saved place (D108).
   */
  raiseFurthest: z.boolean().optional().default(true),
  /**
   * Intentional writes only: keep the furthest high-water mark instead of following
   * the saved place. Used when leaving Skim restores the pre-skim continue point.
   */
  preserveFurthest: z.boolean().optional().default(false),
});

booksRouter.put("/:id/progress", mutationLimiter, async (req, res) => {
  const user = currentUser(req);
  const bookId = idParam(req.params.id);
  const body = putProgressBody.parse(req.body);

  const book = await findOwnedBook(user.id, bookId, bookProgressSelect);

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
    raiseFurthest: body.raiseFurthest,
    preserveFurthest: body.preserveFurthest,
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
      select: progressSelect,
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
    progress: row,
    /** true = auto-save was behind/equal so continue-here did not move (D050) */
    skippedCurrent,
  });
});

// ---------- POST /books/:id/offline-log — paper / real-life reading (D021, D091) ----------

const offlineLogPlace = {
  page: z.number().int().positive().optional(),
  percent: z.number().min(0).max(100).optional(),
  /** Page in the owner's paper copy, with its total (remembered on the book) (D114). */
  paperPage: z.number().int().positive().optional(),
  paperPages: z.number().int().positive().max(20_000).optional(),
};

const offlineLogBody = z.object({
  ...offlineLogPlace,
  minutes: z.number().int().positive().max(24 * 60).optional().nullable(),
  note: z.string().trim().max(1000).optional().nullable(),
  /** Calendar day in the account timezone (D109); today = now, past days = local noon. */
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  loggedAt: z.string().datetime().optional(),
  moveCurrentBack: z.boolean().optional().default(false),
});

booksRouter.post("/:id/offline-log", mutationLimiter, withIdempotency, async (req, res) => {
  const user = currentUser(req);
  const bookId = idParam(req.params.id);
  const body = offlineLogBody.parse(req.body);

  const book = await findOwnedBook(user.id, bookId, bookProgressSelect);
  const paperPages = body.paperPages ?? book.paperPages;
  const loggedPosition = offlineLogPosition(book, { ...body, paperPages });

  const account = await prisma.user.findUnique({
    where: { id: user.id },
    select: { readingTimezone: true },
  });
  const loggedAt = resolveOfflineLoggedAt({
    date: body.date,
    loggedAt: body.loggedAt,
    timeZone: normalizeTimeZone(account?.readingTimezone),
  });
  const existing = await prisma.readingProgress.findUnique({
    where: { userId_bookId: { userId: user.id, bookId } },
  });
  const plan = planOfflineLogProgress({
    book,
    logged: loggedPosition,
    existingCurrent: existing ? asPosition(existing.currentPosition) : null,
    existingFurthest: existing ? asPosition(existing.furthestPosition) : null,
    moveCurrentBack: body.moveCurrentBack,
  });
  const { behind, moveCurrent, current, furthest, percentComplete } = plan;

  const result = await prisma.$transaction(async (tx) => {
    if (body.paperPages && body.paperPages !== book.paperPages) {
      await tx.book.update({ where: { id: bookId }, data: { paperPages: body.paperPages } });
    }
    const log = await tx.offlineLog.create({
      data: {
        userId: user.id,
        bookId,
        position: storedLogPosition(loggedPosition, body.paperPage),
        previousCurrent: existing ? asPosition(existing.currentPosition) : NO_PREVIOUS_PLACE,
        previousFurthest: existing ? asPosition(existing.furthestPosition) : NO_PREVIOUS_PLACE,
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
      select: progressSelect,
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

// ---------- Past offline logs: list, edit, delete (D114) ----------

const LOG_NOT_FOUND = { code: "LOG_NOT_FOUND", message: "That reading log wasn't found." };

const logSelect = {
  id: true,
  position: true,
  loggedAt: true,
  minutes: true,
  note: true,
  previousCurrent: true,
  previousFurthest: true,
} as const;

booksRouter.get("/:id/offline-logs", async (req, res) => {
  const user = currentUser(req);
  const book = await findOwnedBook(user.id, idParam(req.params.id), bookProgressSelect);
  const timeZone = await accountTimeZone(user.id);
  const logs = await prisma.offlineLog.findMany({
    where: { userId: user.id, bookId: book.id },
    orderBy: [{ loggedAt: "desc" }, { createdAt: "desc" }],
    take: 200,
    select: logSelect,
  });
  res.setHeader("Cache-Control", "private, no-store");
  res.json({
    paperPages: book.paperPages,
    logs: logs.map((log) => {
      const position = asPosition(log.position);
      return {
        id: log.id,
        date: calendarDateInZone(log.loggedAt, timeZone),
        minutes: log.minutes,
        note: log.note,
        page: isPdfPosition(position) ? position.page : null,
        paperPage: paperPageOf(log.position),
        percent: percentFromFurthest({ ...book, furthest: position }),
      };
    }),
  });
});

const patchLogBody = z.object({
  ...offlineLogPlace,
  minutes: z.number().int().positive().max(24 * 60).optional().nullable(),
  note: z.string().trim().max(1000).optional().nullable(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

booksRouter.patch("/:id/offline-logs/:logId", mutationLimiter, async (req, res) => {
  const user = currentUser(req);
  const bookId = idParam(req.params.id);
  const logId = idParam(req.params.logId, LOG_NOT_FOUND);
  const body = patchLogBody.parse(req.body);
  const book = await findOwnedBook(user.id, bookId, bookProgressSelect);
  const timeZone = await accountTimeZone(user.id);
  const hasPlace =
    body.page !== undefined || body.percent !== undefined || body.paperPage !== undefined;
  const nextPosition = hasPlace
    ? offlineLogPosition(book, { ...body, paperPages: body.paperPages ?? book.paperPages })
    : null;

  const progress = await prisma.$transaction(async (tx) => {
    await lockUser(tx, user.id);
    const log = await tx.offlineLog.findFirst({
      where: { id: logId, bookId, userId: user.id },
      select: logSelect,
    });
    if (!log) {throw new AppError(404, LOG_NOT_FOUND.code, LOG_NOT_FOUND.message);}
    const logged = asPosition(log.position);
    const sameDay = !body.date || body.date === calendarDateInZone(log.loggedAt, timeZone);
    const data: Prisma.OfflineLogUpdateInput = {
      ...(body.minutes !== undefined && { minutes: body.minutes }),
      ...(body.note !== undefined && { note: body.note || null }),
      ...(!sameDay && { loggedAt: resolveOfflineLoggedAt({ date: body.date, timeZone }) }),
    };
    if (body.paperPages && body.paperPages !== book.paperPages) {
      await tx.book.update({ where: { id: bookId }, data: { paperPages: body.paperPages } });
    }
    if (nextPosition) {
      data.position = storedLogPosition(nextPosition, body.paperPage);
    }
    if (nextPosition && !samePlace(nextPosition, logged)) {
      // Undo the old place, then apply the corrected one like a fresh log.
      const base = await undoLogProgress(tx, { userId: user.id, bookId, book, log });
      const plan = planOfflineLogProgress({
        book,
        logged: nextPosition,
        existingCurrent: base?.current ?? null,
        existingFurthest: base?.furthest ?? null,
        moveCurrentBack: false,
      });
      data.previousCurrent = base?.current ?? NO_PREVIOUS_PLACE;
      data.previousFurthest = base?.furthest ?? NO_PREVIOUS_PLACE;
      await writeLogProgress(tx, { userId: user.id, bookId, ...plan });
    }
    await tx.offlineLog.update({ where: { id: logId }, data });
    return tx.readingProgress.findUnique({ where: { bookId }, select: progressSelect });
  });
  res.json({ progress });
});

booksRouter.delete("/:id/offline-logs/:logId", mutationLimiter, async (req, res) => {
  const user = currentUser(req);
  const bookId = idParam(req.params.id);
  const logId = idParam(req.params.logId, LOG_NOT_FOUND);
  const book = await findOwnedBook(user.id, bookId, bookProgressSelect);
  const progress = await prisma.$transaction(async (tx) => {
    await lockUser(tx, user.id);
    const log = await tx.offlineLog.findFirst({
      where: { id: logId, bookId, userId: user.id },
      select: logSelect,
    });
    if (!log) {throw new AppError(404, LOG_NOT_FOUND.code, LOG_NOT_FOUND.message);}
    await undoLogProgress(tx, { userId: user.id, bookId, book, log });
    await tx.offlineLog.delete({ where: { id: logId } });
    return tx.readingProgress.findUnique({ where: { bookId }, select: progressSelect });
  });
  res.json({ progress });
});

type OwnedLog = Prisma.OfflineLogGetPayload<{ select: typeof logSelect }>;
type LogBook = Prisma.BookGetPayload<{ select: typeof bookProgressSelect }>;

/** Serialize log edits per user so two undos can't both restore from the same snapshot. */
async function lockUser(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId}::uuid FOR UPDATE`;
}

/** Remove a log's effect on saved progress. Returns the place left behind, or null when none is left. */
async function undoLogProgress(
  tx: Prisma.TransactionClient,
  args: { userId: string; bookId: string; book: LogBook; log: OwnedLog },
): Promise<{ current: ProgressPosition; furthest: ProgressPosition } | null> {
  const { userId, bookId, book, log } = args;
  const logged = asPosition(log.position);
  const previousCurrent = asPreviousPlace(log.previousCurrent);
  const previousFurthest = asPreviousPlace(log.previousFurthest);

  // Later logs that remembered this log's place now remember the place before it.
  if (previousCurrent && previousFurthest) {
    const others = await tx.offlineLog.findMany({
      where: { userId, bookId, id: { not: log.id } },
      select: { id: true, previousCurrent: true, previousFurthest: true },
    });
    for (const other of others) {
      const current = asPreviousPlace(other.previousCurrent);
      const furthest = asPreviousPlace(other.previousFurthest);
      const fixCurrent = current && !("none" in current) && samePlace(current, logged);
      const fixFurthest = furthest && !("none" in furthest) && samePlace(furthest, logged);
      if (fixCurrent || fixFurthest) {
        await tx.offlineLog.update({
          where: { id: other.id },
          data: {
            ...(fixCurrent && { previousCurrent }),
            ...(fixFurthest && { previousFurthest }),
          },
        });
      }
    }
  }

  const row = await tx.readingProgress.findUnique({ where: { bookId } });
  if (!row) {return null;}
  const current = asPosition(row.currentPosition);
  const furthest = asPosition(row.furthestPosition);
  const undo = undoOfflineLog({ book, logged, previousCurrent, previousFurthest, current, furthest });
  if (undo.kind === "unchanged") {return { current, furthest };}
  if (undo.kind === "clear") {
    await tx.readingProgress.delete({ where: { bookId } });
    return null;
  }
  await writeLogProgress(tx, { userId, bookId, ...undo });
  return { current: undo.current, furthest: undo.furthest };
}

async function writeLogProgress(
  tx: Prisma.TransactionClient,
  args: {
    userId: string;
    bookId: string;
    current: ProgressPosition;
    furthest: ProgressPosition;
    percentComplete: number;
  },
): Promise<void> {
  const data = {
    currentPosition: args.current,
    furthestPosition: args.furthest,
    percentComplete: args.percentComplete,
    syncVersion: await nextSyncVersion(tx, args.userId),
  };
  await tx.readingProgress.upsert({
    where: { bookId: args.bookId },
    create: { userId: args.userId, bookId: args.bookId, ...data },
    update: data,
  });
}

async function accountTimeZone(userId: string): Promise<string> {
  const account = await prisma.user.findUnique({
    where: { id: userId },
    select: { readingTimezone: true },
  });
  return normalizeTimeZone(account?.readingTimezone);
}

/** Keep the paper page next to the converted place so the list shows what was typed. */
function storedLogPosition(position: ProgressPosition, paperPage: number | undefined) {
  return paperPage ? { ...position, paperPage } : position;
}

function paperPageOf(value: unknown): number | null {
  const parsed = z.object({ paperPage: z.number() }).safeParse(value);
  return parsed.success ? parsed.data.paperPage : null;
}

function asPreviousPlace(value: unknown): PreviousPlace {
  if (value === null || value === undefined) {return null;}
  return typeof value === "object" && "none" in value ? NO_PREVIOUS_PLACE : asPosition(value);
}

// ---------- Reading sessions (D047 / D109) ----------

const startSessionBody = z.object({
  clientSessionKey: z.string().uuid().optional(),
});

const checkpointBody = z.object({
  sequence: z.number().int().positive(),
});

booksRouter.post("/:id/sessions", mutationLimiter, withIdempotency, async (req, res) => {
  const user = currentUser(req);
  const bookId = idParam(req.params.id);
  await findOwnedBook(user.id, bookId);
  const body = startSessionBody.parse(req.body ?? {});
  const deviceId = await touchDevice(user.id, req.deviceId);

  const { session, created } = await prisma.$transaction(async (tx) =>
    startReadingSession(tx, {
      userId: user.id,
      bookId,
      deviceId,
      clientSessionKey: body.clientSessionKey ?? null,
      idempotencyKey: idempotencyKeyOf(req),
    }),
  );

  res.status(created ? 201 : 200).json({ session });
});

booksRouter.post(
  "/:id/sessions/:sessionId/checkpoint",
  mutationLimiter,
  withIdempotency,
  async (req, res) => {
    const user = currentUser(req);
    const bookId = idParam(req.params.id);
    const sessionId = idParam(req.params.sessionId, {
      code: "SESSION_NOT_FOUND",
      message: "That reading session wasn't found or already ended.",
    });
    await findOwnedBook(user.id, bookId);
    const body = checkpointBody.parse(req.body ?? {});

    const result = await prisma.$transaction(async (tx) =>
      checkpointReadingSession(tx, {
        userId: user.id,
        bookId,
        sessionId,
        sequence: body.sequence,
      }),
    );

    res.json({
      session: result.session,
      advanced: result.advanced,
      closedForGap: result.closedForGap,
    });
  },
);

booksRouter.post("/:id/sessions/:sessionId/end", mutationLimiter, withIdempotency, async (req, res) => {
  const user = currentUser(req);
  const bookId = idParam(req.params.id);
  const sessionId = idParam(req.params.sessionId, {
    code: "SESSION_NOT_FOUND",
    message: "That reading session wasn't found or already ended.",
  });
  await findOwnedBook(user.id, bookId);

  const { session } = await prisma.$transaction(async (tx) =>
    endReadingSession(tx, {
      userId: user.id,
      bookId,
      sessionId,
      idempotencyKey: idempotencyKeyOf(req),
    }),
  );

  res.json({ session });
});

// ---------- helpers ----------

/** Route params must be a single UUID; anything else is simply "not found". */
function idParam(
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

async function findOwnedBook<S extends Prisma.BookSelect>(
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

function coverTooLarge() {
  return new AppError(413, "COVER_TOO_LARGE", "Covers can be at most 2 MB.");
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
