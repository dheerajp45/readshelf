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

/** Calendar date `YYYY-MM-DD` for an instant in the given timezone. */
export function calendarDateInZone(instant: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: normalizeTimeZone(timeZone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);
  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;
  if (!year || !month || !day) {
    return instant.toISOString().slice(0, 10);
  }
  return `${year}-${month}-${day}`;
}

/**
 * UTC instant for local midnight of `YYYY-MM-DD` in `timeZone`.
 * Binary-searches a day window so DST transitions stay correct.
 */
export function zonedMidnightUtc(dateStr: string, timeZone: string): Date {
  const zone = normalizeTimeZone(timeZone);
  // Rough UTC guess: treat the YMD as UTC noon, then walk.
  const { y, m, d } = parseYmd(dateStr);
  const guess = Date.UTC(y, m - 1, d, 12, 0, 0);
  // Refine: find the UTC ms where the zoned calendar date flips to dateStr.
  let lo = guess - 36 * 60 * 60 * 1000;
  let hi = guess + 36 * 60 * 60 * 1000;
  while (hi - lo > 1000) {
    const mid = Math.floor((lo + hi) / 2);
    const midDate = calendarDateInZone(new Date(mid), zone);
    if (midDate < dateStr) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  // hi is first ms whose calendar date is >= dateStr; snap to second.
  const start = Math.ceil(hi / 1000) * 1000;
  // Walk back if we overshot into the previous calendar day.
  let ms = start;
  while (calendarDateInZone(new Date(ms), zone) > dateStr) {
    ms -= 1000;
  }
  while (calendarDateInZone(new Date(ms - 1000), zone) === dateStr) {
    ms -= 1000;
  }
  return new Date(ms);
}

/** Exclusive end = next calendar day's midnight in zone. */
export function zonedDayBounds(dateStr: string, timeZone: string): { start: Date; end: Date } {
  const start = zonedMidnightUtc(dateStr, timeZone);
  const next = addCalendarDays(dateStr, 1);
  const end = zonedMidnightUtc(next, timeZone);
  return { start, end };
}

/** True only for a real Gregorian calendar date written as YYYY-MM-DD. */
export function isValidCalendarDate(value: string): boolean {
  if (!DATE_RE.test(value)) {
    return false;
  }
  const [y, m, d] = value.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(2000, 0, 1));
  date.setUTCFullYear(y, m - 1, d);
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export function addCalendarDays(dateStr: string, days: number): string {
  const { y, m, d } = parseYmd(dateStr);
  const utc = new Date(Date.UTC(y, m - 1, d + days));
  return utc.toISOString().slice(0, 10);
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
