/**
 * Paper / real-life reading log rules (D007, D021, D084, D091, D109).
 * Pure helpers — the offline-log route calls these, tests cover them directly.
 */

import { AppError } from "../errors.js";
import { epubPercentToPosition, isBehind } from "./epub-position.js";
import { comparePositions, isPdfPosition, maxPosition, percentFromFurthest } from "./progress.js";
import type { ProgressPosition } from "./progress.js";
import { calendarDateInZone, isValidCalendarDate, zonedDayBounds } from "./timezone.js";

export type OfflineLogBook = {
  format: "pdf" | "epub";
  totalPages: number | null;
  totalChars: number | null;
  spineCharCounts: Array<number>;
};

/** PDF page or EPUB overall % → the comparable stored position (D021, D084). */
export function offlineLogPosition(
  book: OfflineLogBook,
  input: {
    page?: number | null;
    percent?: number | null;
    paperPage?: number | null;
    paperPages?: number | null;
  },
): ProgressPosition {
  if (input.paperPage !== null && input.paperPage !== undefined) {
    return paperPagePosition(book, input.paperPage, input.paperPages ?? null);
  }
  if (book.format === "pdf") {
    if (input.page === null || input.page === undefined) {
      throw new AppError(400, "VALIDATION_ERROR", "PDF logs need a page number.");
    }
    if (book.totalPages && input.page > book.totalPages) {
      throw new AppError(400, "VALIDATION_ERROR", `Page must be between 1 and ${book.totalPages}.`);
    }
    return { page: input.page };
  }
  if (input.percent === null || input.percent === undefined) {
    throw new AppError(400, "VALIDATION_ERROR", "EPUB logs need an overall percent.");
  }
  return epubPercentToPosition(input.percent, book.spineCharCounts, book.totalChars);
}

/**
 * Next current/furthest after a paper log (D091):
 * ahead → current moves; behind → only with moveCurrentBack; furthest is always max-only.
 */
export function planOfflineLogProgress(args: {
  book: OfflineLogBook;
  logged: ProgressPosition;
  existingCurrent: ProgressPosition | null;
  existingFurthest: ProgressPosition | null;
  moveCurrentBack: boolean;
}): {
  current: ProgressPosition;
  furthest: ProgressPosition;
  percentComplete: number;
  behind: boolean;
  moveCurrent: boolean;
} {
  const { book, logged, existingCurrent, existingFurthest } = args;
  const behind = existingCurrent ? isBehind(logged, existingCurrent) : false;
  const moveCurrent = !behind || args.moveCurrentBack;
  const furthest = existingFurthest ? maxPosition(existingFurthest, logged) : logged;
  const current = moveCurrent ? logged : (existingCurrent ?? logged);
  const percentComplete = percentFromFurthest({
    furthest,
    totalPages: book.totalPages,
    spineCharCounts: book.spineCharCounts,
    totalChars: book.totalChars,
  });
  return { current, furthest, percentComplete, behind, moveCurrent };
}

/**
 * When the paper reading happened. Activity groups paper minutes by `loggedAt`
 * in the account timezone (D109), so a calendar `date` must land inside that day there:
 * today → now; an earlier day → local noon of that day. Future days are rejected.
 */
export function resolveOfflineLoggedAt(args: {
  date?: string | null;
  loggedAt?: string | null;
  timeZone: string;
  now?: Date;
}): Date {
  const now = args.now ?? new Date();
  if (args.date) {
    if (!isValidCalendarDate(args.date)) {
      throw new AppError(400, "INVALID_DATE", "Use a valid calendar date like 2026-01-15.");
    }
    const today = calendarDateInZone(now, args.timeZone);
    if (args.date > today) {
      throw new AppError(400, "INVALID_DATE", "You can't log reading for a future date.");
    }
    if (args.date === today) {
      return now;
    }
    const { start, end } = zonedDayBounds(args.date, args.timeZone);
    const noon = new Date(start.getTime() + 12 * 60 * 60 * 1000);
    // Short DST days: stay strictly inside the local day.
    return noon < end ? noon : new Date(Math.floor((start.getTime() + end.getTime()) / 2));
  }
  if (args.loggedAt) {
    const at = new Date(args.loggedAt);
    const latestToday = calendarDateInZone(now, args.timeZone);
    if (calendarDateInZone(at, args.timeZone) > latestToday) {
      throw new AppError(400, "INVALID_DATE", "You can't log reading for a future date.");
    }
    return at;
  }
  return now;
}


/** Page in the owner's paper copy → the same share of this file (D114). */
function paperPagePosition(
  book: OfflineLogBook,
  paperPage: number,
  paperPages: number | null,
): ProgressPosition {
  if (!paperPages) {
    throw new AppError(400, "VALIDATION_ERROR", "Add how many pages your paper copy has.");
  }
  if (paperPage > paperPages) {
    throw new AppError(400, "VALIDATION_ERROR", `Page must be between 1 and ${paperPages}.`);
  }
  const share = paperPage / paperPages;
  if (book.format === "epub") {
    return epubPercentToPosition(share * 100, book.spineCharCounts, book.totalChars);
  }
  if (!book.totalPages) {
    throw new AppError(400, "VALIDATION_ERROR", "This PDF has no page count, so log its own page number.");
  }
  return { page: Math.max(1, Math.round(share * book.totalPages)) };
}

/** Stored when a log was the first progress a book ever had. */
export const NO_PREVIOUS_PLACE = { none: true } as const;
export type PreviousPlace = ProgressPosition | typeof NO_PREVIOUS_PLACE | null;

export type UndoResult =
  | { kind: "unchanged" }
  /** The log was the book's only progress: it goes back to "not started". */
  | { kind: "clear" }
  | { kind: "restore"; current: ProgressPosition; furthest: ProgressPosition; percentComplete: number };

/**
 * Take a log's effect back out of the saved progress (D114). Only undoes a place that is still
 * exactly where this log put it: reading since then, or an older log with no memory, is left alone.
 */
export function undoOfflineLog(args: {
  book: OfflineLogBook;
  logged: ProgressPosition;
  previousCurrent: PreviousPlace;
  previousFurthest: PreviousPlace;
  current: ProgressPosition;
  furthest: ProgressPosition;
}): UndoResult {
  const { book, logged, previousCurrent, previousFurthest } = args;
  const undoCurrent = previousCurrent !== null && samePlace(args.current, logged);
  const undoFurthest = previousFurthest !== null && samePlace(args.furthest, logged);
  if (undoCurrent && undoFurthest && "none" in previousCurrent) {
    return { kind: "clear" };
  }
  const current = undoCurrent && !("none" in previousCurrent) ? previousCurrent : args.current;
  const furthest =
    undoFurthest && !("none" in previousFurthest)
      ? maxPosition(previousFurthest, current)
      : args.furthest;
  if (samePlace(current, args.current) && samePlace(furthest, args.furthest)) {
    return { kind: "unchanged" };
  }
  return {
    kind: "restore",
    current,
    furthest,
    percentComplete: percentFromFurthest({
      furthest,
      totalPages: book.totalPages,
      spineCharCounts: book.spineCharCounts,
      totalChars: book.totalChars,
    }),
  };
}

export function samePlace(a: ProgressPosition, b: ProgressPosition): boolean {
  return isPdfPosition(a) === isPdfPosition(b) && comparePositions(a, b) === 0;
}
