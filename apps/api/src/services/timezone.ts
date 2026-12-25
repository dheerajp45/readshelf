/**
 * Calendar helpers for activity grouping in an account IANA timezone (D109).
 * Uses Intl only — no extra date library.
 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseYmd(dateStr: string): { y: number; m: number; d: number } {
  if (!DATE_RE.test(dateStr)) {
    throw new Error(`Invalid calendar date: ${dateStr}`);
  }
  const [y, m, d] = dateStr.split("-").map(Number) as [number, number, number];
  return { y, m, d };
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function normalizeTimeZone(value: string | null | undefined): string {
  if (value && isValidTimeZone(value)) {
    return value;
  }
  return "UTC";
}

/** Building a formatter is ~100x slower than using one, and totals need thousands of dates. */
const dateFormatters = new Map<string, Intl.DateTimeFormat>();
const MAX_CACHED_ZONES = 200;

function dateFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = dateFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: normalizeTimeZone(timeZone),
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    if (dateFormatters.size >= MAX_CACHED_ZONES) {
      dateFormatters.clear();
    }
    dateFormatters.set(timeZone, formatter);
  }
  return formatter;
}

/** Calendar date `YYYY-MM-DD` for an instant in the given timezone. */
export function calendarDateInZone(instant: Date, timeZone: string): string {
  const parts = dateFormatter(timeZone).formatToParts(instant);
  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;
  if (!year || !month || !day) {
    return instant.toISOString().slice(0, 10);
  }
  return `${year.padStart(4, "0")}-${month}-${day}`;
}

const midnights = new Map<string, number>();
const MAX_CACHED_MIDNIGHTS = 20_000;

/**
 * UTC instant for local midnight of `YYYY-MM-DD` in `timeZone`: the first second whose local date
 * is that day. Binary search over a 3-day window, so DST changes stay correct and the work is fixed.
 */
export function zonedMidnightUtc(dateStr: string, timeZone: string): Date {
  const key = `${timeZone}|${dateStr}`;
  const cached = midnights.get(key);
  if (cached !== undefined) {
    return new Date(cached);
  }
  const noon = Math.floor(utcTime(parseYmd(dateStr), 12) / 1000);
  let before = noon - 36 * 60 * 60;
  let onOrAfter = noon + 36 * 60 * 60;
  while (onOrAfter - before > 1) {
    const middle = Math.floor((before + onOrAfter) / 2);
    if (calendarDateInZone(new Date(middle * 1000), timeZone) < dateStr) {
      before = middle;
    } else {
      onOrAfter = middle;
    }
  }
  if (midnights.size >= MAX_CACHED_MIDNIGHTS) {
    midnights.clear();
  }
  midnights.set(key, onOrAfter * 1000);
  return new Date(onOrAfter * 1000);
}

/** Date.UTC reads years 0-99 as 1900-1999, so set the year on its own. */
function utcTime({ y, m, d }: { y: number; m: number; d: number }, hour = 0): number {
  const date = new Date(Date.UTC(2000, 0, 1, hour));
  date.setUTCFullYear(y, m - 1, d);
  return date.getTime();
}

/** Exclusive end = next calendar day's midnight in zone. */
export function zonedDayBounds(dateStr: string, timeZone: string): { start: Date; end: Date } {
  const start = zonedMidnightUtc(dateStr, timeZone);
  const next = addCalendarDays(dateStr, 1);
  const end = zonedMidnightUtc(next, timeZone);
  return { start, end };
}

/** Nobody reads outside these years; the limits also keep date maths well-defined. */
const MIN_YEAR = 1900;
const MAX_YEAR = 2200;

/** True only for a real calendar date written as YYYY-MM-DD, in a sensible year. */
export function isValidCalendarDate(value: string): boolean {
  if (!DATE_RE.test(value)) {
    return false;
  }
  const [y, m, d] = value.split("-").map(Number) as [number, number, number];
  if (y < MIN_YEAR || y > MAX_YEAR) {
    return false;
  }
  const date = new Date(utcTime({ y, m, d }));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export function addCalendarDays(dateStr: string, days: number): string {
  const { y, m, d } = parseYmd(dateStr);
  return new Date(utcTime({ y, m, d: d + days })).toISOString().slice(0, 10);
}

/** Monday–Sunday week containing `dateStr` (ISO-like: Monday start). */
export function weekBoundsContaining(dateStr: string, timeZone: string): { start: Date; end: Date; startDate: string; endDate: string } {
  const { y, m, d } = parseYmd(dateStr);
  const probe = new Date(Date.UTC(y, m - 1, d, 12));
  // Get weekday in zone for noon on that calendar date via the zoned midnight + 12h.
  const mid = new Date(zonedMidnightUtc(dateStr, timeZone).getTime() + 12 * 60 * 60 * 1000);
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone: normalizeTimeZone(timeZone),
    weekday: "short",
  }).format(mid);
  const offset: Record<string, number> = {
    Mon: 0,
    Tue: 1,
    Wed: 2,
    Thu: 3,
    Fri: 4,
    Sat: 5,
    Sun: 6,
  };
  const fromMonday = offset[weekday] ?? ((probe.getUTCDay() + 6) % 7);
  const startDate = addCalendarDays(dateStr, -fromMonday);
  const endDateExclusive = addCalendarDays(startDate, 7);
  return {
    startDate,
    endDate: addCalendarDays(endDateExclusive, -1),
    start: zonedMidnightUtc(startDate, timeZone),
    end: zonedMidnightUtc(endDateExclusive, timeZone),
  };
}

export function listCalendarDays(fromInclusive: string, toInclusive: string): Array<string> {
  const out: Array<string> = [];
  let cur = fromInclusive;
  while (cur <= toInclusive) {
    out.push(cur);
    cur = addCalendarDays(cur, 1);
  }
  return out;
}
