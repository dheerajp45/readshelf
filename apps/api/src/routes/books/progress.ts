import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../db.js";
import { mutationLimiter } from "../../middleware/rate-limit.js";
import { currentUser } from "../../middleware/session.js";
import { markBookFinished } from "../../services/book-finish.js";
import { touchDevice } from "../../services/devices.js";
import { recordEvent } from "../../services/events.js";
import { samePlace } from "../../services/offline-log.js";
import { applyProgressWrite, percentFromFurthest } from "../../services/progress.js";
import { nextSyncVersion } from "../../services/sync.js";
import {
  asPosition,
  bookProgressSelect,
  epubPositionSchema,
  findOwnedBook,
  idParam,
  lockUser,
  normalizePosition,
  pdfPositionSchema,
  progressSelect,
} from "./shared.js";

export const progressRouter = Router();

// ---------- GET /books/:id/progress ----------

progressRouter.get("/:id/progress", async (req, res) => {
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

progressRouter.put("/:id/progress", mutationLimiter, async (req, res) => {
  const user = currentUser(req);
  const bookId = idParam(req.params.id);
  const body = putProgressBody.parse(req.body);

  const book = await findOwnedBook(user.id, bookId, bookProgressSelect);

  const incoming = normalizePosition(book.format, body.position, book.totalPages);

  const deviceId = await touchDevice(user.id, req.deviceId);

  const { row, skippedCurrent } = await prisma.$transaction(async (tx) => {
    // Read inside the lock: two saves at once must not both start from the same old place
    await lockUser(tx, user.id);
    const existing = await tx.readingProgress.findUnique({
      where: { userId_bookId: { userId: user.id, bookId } },
      select: progressSelect,
    });
    const existingFurthest = existing ? asPosition(existing.furthestPosition) : null;

    const { current, furthest, skippedCurrent } = applyProgressWrite({
      incoming,
      intentional: body.intentional,
      existingCurrent: existing ? asPosition(existing.currentPosition) : null,
      existingFurthest,
      raiseFurthest: body.raiseFurthest,
      preserveFurthest: body.preserveFurthest,
    });
    // An auto-save that moved nothing must not look like news from this device (D092)
    if (existing && existingFurthest && skippedCurrent && samePlace(furthest, existingFurthest)) {
      return { row: existing, skippedCurrent };
    }

    const percentComplete = percentFromFurthest({
      furthest,
      totalPages: book.totalPages,
      spineCharCounts: book.spineCharCounts,
      totalChars: book.totalChars,
    });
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
        ...(skippedCurrent ? {} : { lastDeviceId: deviceId }),
        syncVersion,
      },
      select: progressSelect,
    });
    await markBookFinished(tx, {
      userId: user.id,
      bookId,
      percentComplete,
      finishedAt: new Date(),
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
    return { row: saved, skippedCurrent };
  });

  res.json({
    progress: row,
    /** true = auto-save was behind/equal so continue-here did not move (D050) */
    skippedCurrent,
  });
});
