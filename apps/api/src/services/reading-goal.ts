/**
 * Yearly reading goal maths (D129). Pure: the route loads the numbers, tests cover this directly.
 * Everything uses the reader's own calendar day (`YYYY-MM-DD` in the account timezone, D109).
 */

import { zonedMidnightUtc } from "./timezone.js";
import type { DaySeconds } from "./reading-activity.js";

export type GoalKind = "books" | "hours";

/** Highest goal we accept: far above any real reader, and an hours goal can't exceed a year. */
export const MAX_GOAL_TARGET: Record<GoalKind, number> = { books: 1000, hours: 8760 };

export type GoalProgress = {
  /** In the goal's own unit. Hours are rounded down to one decimal. */
  done: number;
  status: "reached" | "on_track" | "behind";
  /** Whole books or hours behind today's expected amount; 0 unless `status` is "behind". */
  behind: number;
};

const DAY_MS = 86_400_000;
const SECONDS_PER_HOUR = 3600;

export function yearOf(date: string): number {
  return Number(date.slice(0, 4));
}

/** First instant of the year and of the next one, in the reader's timezone. */
export function zonedYearBounds(year: number, timeZone: string): { start: Date; end: Date } {
  return {
    start: zonedMidnightUtc(`${year}-01-01`, timeZone),
    end: zonedMidnightUtc(`${year + 1}-01-01`, timeZone),
  };
}

/** Reading time of the days inside `year`. A session across New Year's midnight is already split by day. */
export function secondsInYear(days: Map<string, DaySeconds>, year: number): number {
  let seconds = 0;
  for (const [date, day] of days) {
    if (yearOf(date) === year) {
      seconds += day.totalSeconds;
    }
  }
  return seconds;
}

/**
 * Where the reader is against an even pace through the year. Only full days that have passed count
 * (today is still open), and only whole books or hours, so nobody is "behind" by a fraction.
 */
export function goalProgress(args: {
  kind: GoalKind;
  target: number;
  /** Books finished, or seconds read, this year. */
  amount: number;
  today: string;
}): GoalProgress {
  const { kind, target, amount, today } = args;
  const unit = kind === "hours" ? SECONDS_PER_HOUR : 1;
  const done = kind === "hours" ? Math.floor((amount * 10) / unit) / 10 : amount;
  if (amount >= target * unit) {
    return { done, status: "reached", behind: 0 };
  }
  const year = yearOf(today);
  const yearStart = Date.UTC(year, 0, 1);
  const daysInYear = (Date.UTC(year + 1, 0, 1) - yearStart) / DAY_MS;
  const daysPassed = (Date.parse(`${today}T00:00:00Z`) - yearStart) / DAY_MS;
  // Whole numbers until the last step, so an exact pace never rounds the wrong way
  const missing = target * unit * daysPassed - amount * daysInYear;
  const behind = Math.max(0, Math.floor(missing / (daysInYear * unit)));
  return { done, status: behind > 0 ? "behind" : "on_track", behind };
}
