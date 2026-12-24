/**
 * Paper / real-life reading log rules (D007, D021, D084, D091, D109).
 * Pure helpers — the offline-log route calls these, tests cover them directly.
 */

import { AppError } from "../errors.js";
import { epubPercentToPosition, isBehind } from "./epub-position.js";
import { maxPosition, percentFromFurthest } from "./progress.js";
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
  input: { page?: number | null; percent?: number | null },
): ProgressPosition {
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

