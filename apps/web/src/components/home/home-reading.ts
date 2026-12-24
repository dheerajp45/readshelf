import type { Book } from "@/lib/api";
import type { ActivitySummary } from "@/lib/activity-queries";

/** Most books Home shows under Continue reading (1 large + up to 4 smaller). */
export const CONTINUE_READING_LIMIT = 5;
/** Unopened books suggested when nothing has been started yet. */
export const START_READING_LIMIT = 4;

function percentOf(book: Pick<Book, "percentComplete">): number {
  const value = book.percentComplete;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(100, value));
}

function timeOf(iso: string | null | undefined): number | null {
  if (!iso) {
    return null;
  }
  const time = Date.parse(iso);
  return Number.isNaN(time) ? null : time;
}

/** Rounded 0–100 progress for display. */
export function displayPercent(book: Pick<Book, "percentComplete">): number {
  return Math.round(percentOf(book));
}

/**
 * Books to resume: opened at least once (a saved place exists), not finished
 * (library rule: stored percentComplete >= 100), most recently read first.
 */
export function selectContinueReading(
  books: ReadonlyArray<Book>,
  limit = CONTINUE_READING_LIMIT,
): Array<Book> {
  return books
    .filter((book) => timeOf(book.progressUpdatedAt) !== null && percentOf(book) < 100)
    .toSorted((a, b) => {
      const diff = (timeOf(b.progressUpdatedAt) ?? 0) - (timeOf(a.progressUpdatedAt) ?? 0);
      if (diff !== 0) {
        return diff;
      }
      return (timeOf(b.createdAt) ?? 0) - (timeOf(a.createdAt) ?? 0);
    })
    .slice(0, limit);
}

/** Never-opened books, newest upload first — suggestions when nothing is in progress. */
export function selectStartReading(
  books: ReadonlyArray<Book>,
  limit = START_READING_LIMIT,
): Array<Book> {
  return books
    .filter((book) => timeOf(book.progressUpdatedAt) === null && percentOf(book) <= 0)
    .toSorted((a, b) => (timeOf(b.createdAt) ?? 0) - (timeOf(a.createdAt) ?? 0))
    .slice(0, limit);
}

export type WeekDay = {
  date: string;
  /** Mon … Sun */
  label: string;
  seconds: number;
  isToday: boolean;
  isFuture: boolean;
};

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

function addDays(date: string, days: number): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) {
    return null;
  }
  const value = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days));
  return value.toISOString().slice(0, 10);
}

/**
 * The account-timezone Monday–Sunday week (summary.week), with minutes per day
 * taken from the server heatmap. Days after today are marked future.
 */
export function buildWeekDays(
  summary: Pick<ActivitySummary, "week" | "today" | "heatmap">,
): Array<WeekDay> {
  const seconds = new Map(summary.heatmap.days.map((day) => [day.date, day.seconds]));
  const days: Array<WeekDay> = [];
  for (let index = 0; index < 7; index++) {
    const date = addDays(summary.week.startDate, index);
    if (!date) {
      return [];
    }
    days.push({
      date,
      label: WEEKDAY_LABELS[index]!,
      seconds: seconds.get(date) ?? 0,
      isToday: date === summary.today.date,
      isFuture: date > summary.today.date,
    });
  }
  return days;
}
