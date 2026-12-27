import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../db.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { AppError } from "../../errors.js";
import { idempotencyKeyOf, withIdempotency } from "../../middleware/idempotency.js";
import { mutationLimiter } from "../../middleware/rate-limit.js";
import { currentUser } from "../../middleware/session.js";
import { correctBookFinish, markBookFinished } from "../../services/book-finish.js";
import { touchDevice } from "../../services/devices.js";
import { isBehind } from "../../services/epub-position.js";
import { recordEvent } from "../../services/events.js";
import { MAX_LOGS_PER_BOOK, limitReached } from "../../services/limits.js";
import {
  NO_PREVIOUS_PLACE,
  offlineLogPosition,
  planOfflineLogProgress,
  resolveOfflineLoggedAt,
  samePlace,
  undoOfflineLog,
} from "../../services/offline-log.js";
import type { PreviousPlace } from "../../services/offline-log.js";
import { isPdfPosition, percentFromFurthest } from "../../services/progress.js";
import type { ProgressPosition } from "../../services/progress.js";
import { nextSyncVersion } from "../../services/sync.js";
import { calendarDateInZone, normalizeTimeZone } from "../../services/timezone.js";
import {
  asPosition,
  bookProgressSelect,
  findOwnedBook,
  idParam,
  lockUser,
  progressSelect,
} from "./shared.js";

export const offlineLogsRouter = Router();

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

offlineLogsRouter.post("/:id/offline-log", mutationLimiter, withIdempotency, async (req, res) => {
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
  const deviceId = await touchDevice(user.id, req.deviceId);

  const result = await prisma.$transaction(async (tx) => {
    await lockUser(tx, user.id);
    if ((await tx.offlineLog.count({ where: { userId: user.id, bookId } })) >= MAX_LOGS_PER_BOOK) {
      throw limitReached("This book has too many reading logs. Delete some old ones first.");
    }
    const existing = await tx.readingProgress.findUnique({
      where: { userId_bookId: { userId: user.id, bookId } },
    });
    const { behind, moveCurrent, current, furthest, percentComplete } = planOfflineLogProgress({
      book,
      logged: loggedPosition,
      existingCurrent: existing ? asPosition(existing.currentPosition) : null,
      existingFurthest: existing ? asPosition(existing.furthestPosition) : null,
      moveCurrentBack: body.moveCurrentBack,
    });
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
    // The day of the reading, not of the typing: a December book logged in January counts for December
    await markBookFinished(tx, { userId: user.id, bookId, percentComplete, finishedAt: loggedAt });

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

offlineLogsRouter.get("/:id/offline-logs", async (req, res) => {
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
        percent: percentAt(book, position),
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

offlineLogsRouter.patch("/:id/offline-logs/:logId", mutationLimiter, async (req, res) => {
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
    const loggedAt = sameDay
      ? log.loggedAt
      : resolveOfflineLoggedAt({ date: body.date, timeZone });
    const data: Prisma.OfflineLogUpdateInput = {
      ...(body.minutes !== undefined && { minutes: body.minutes }),
      ...(body.note !== undefined && { note: body.note || null }),
      loggedAt,
    };
    if (body.paperPages && body.paperPages !== book.paperPages) {
      await tx.book.update({ where: { id: bookId }, data: { paperPages: body.paperPages } });
    }
    if (nextPosition) {
      data.position = storedLogPosition(nextPosition, body.paperPage);
    }
    if (nextPosition && !samePlace(nextPosition, logged)) {
      const movedBack = await logMovedPlaceBack(tx, bookId, log);
      // Undo the old place, then apply the corrected one like a fresh log.
      const base = await undoLogProgress(tx, { userId: user.id, bookId, book, log });
      const plan = planOfflineLogProgress({
        book,
        logged: nextPosition,
        existingCurrent: base?.current ?? null,
        existingFurthest: base?.furthest ?? null,
        moveCurrentBack: movedBack,
      });
      data.previousCurrent = base?.current ?? NO_PREVIOUS_PLACE;
      data.previousFurthest = base?.furthest ?? NO_PREVIOUS_PLACE;
      await writeLogProgress(tx, { userId: user.id, bookId, ...plan });
    }
    await tx.offlineLog.update({ where: { id: logId }, data });
    await correctBookFinish(tx, {
      userId: user.id,
      bookId,
      before: { loggedAt: log.loggedAt, percentComplete: percentAt(book, logged) },
      after: { loggedAt, percentComplete: percentAt(book, nextPosition ?? logged) },
    });
    return tx.readingProgress.findUnique({ where: { bookId }, select: progressSelect });
  });
  res.json({ progress });
});

offlineLogsRouter.delete("/:id/offline-logs/:logId", mutationLimiter, async (req, res) => {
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
    await correctBookFinish(tx, {
      userId: user.id,
      bookId,
      before: {
        loggedAt: log.loggedAt,
        percentComplete: percentAt(book, asPosition(log.position)),
      },
      after: null,
    });
    return tx.readingProgress.findUnique({ where: { bookId }, select: progressSelect });
  });
  res.json({ progress });
});

type OwnedLog = Prisma.OfflineLogGetPayload<{ select: typeof logSelect }>;
type LogBook = Prisma.BookGetPayload<{ select: typeof bookProgressSelect }>;

/** Share of the book a place stands for, by the library's rule. */
function percentAt(book: LogBook, position: ProgressPosition): number {
  return percentFromFurthest({ ...book, furthest: position });
}

/** True when this log took the reader back on purpose and they are still at that place. */
async function logMovedPlaceBack(
  tx: Prisma.TransactionClient,
  bookId: string,
  log: OwnedLog,
): Promise<boolean> {
  const previous = asPreviousPlace(log.previousCurrent);
  if (!previous || "none" in previous) {return false;}
  const logged = asPosition(log.position);
  const row = await tx.readingProgress.findUnique({
    where: { bookId },
    select: { currentPosition: true },
  });
  return (
    row !== null &&
    isBehind(logged, previous) &&
    samePlace(asPosition(row.currentPosition), logged)
  );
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
