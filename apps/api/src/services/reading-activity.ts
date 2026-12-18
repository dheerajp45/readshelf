/**
 * Server-authoritative reading-time aggregation (D109).
 * Credits confirmed browser intervals (overlap de-duped) + paper-log minutes.
 */

import { calendarDateInZone, zonedMidnightUtc } from "./timezone.js";

export type SessionIntervalInput = {
  id: string;
  bookId: string;
  startedAt: Date;
  /** Inclusive end of credited time (lastConfirmedAt, or endedAt for completed legacy). */
  creditedUntil: Date;
};

export type PaperLogInput = {
  bookId: string;
  loggedAt: Date;
  /** Whole minutes; null/undefined/0 contribute nothing. */
  minutes: number | null | undefined;
};

export type CreditedSlice = {
  sessionId: string;
  bookId: string;
  startMs: number;
  endMs: number;
  seconds: number;
};

const STREAK_MIN_SECONDS = 60;

/**
 * Attribute overlapping wall-clock time to the most recently started session;
 * session id is the deterministic tie-breaker. Returns non-overlapping slices.
 */
export function attributeOverlappingIntervals(
  sessions: Array<SessionIntervalInput>,
): Array<CreditedSlice> {
  type Event = { ms: number; kind: "start" | "end"; session: SessionIntervalInput };
  const events: Array<Event> = [];
  for (const session of sessions) {
    const startMs = session.startedAt.getTime();
    const endMs = session.creditedUntil.getTime();
    if (!(endMs > startMs)) {
      continue;
    }
    events.push(
      { ms: startMs, kind: "start", session },
      { ms: endMs, kind: "end", session },
    );
  }
  events.sort((a, b) => {
    if (a.ms !== b.ms) {
      return a.ms - b.ms;
    }
    // Process ends before starts at the same instant so zero-length gaps stay clean.
    if (a.kind !== b.kind) {
      return a.kind === "end" ? -1 : 1;
    }
    return a.session.id.localeCompare(b.session.id);
  });

  const active = new Map<string, SessionIntervalInput>();
  let cursor: number | null = null;
  let winner: SessionIntervalInput | null = null;
  const slices: Array<CreditedSlice> = [];

  function pickWinner(): SessionIntervalInput | null {
    let best: SessionIntervalInput | null = null;
    for (const session of active.values()) {
      if (
        !best ||
        session.startedAt.getTime() > best.startedAt.getTime() ||
        (session.startedAt.getTime() === best.startedAt.getTime() && session.id > best.id)
      ) {
        best = session;
      }
    }
    return best;
  }

  function flush(toMs: number) {
    if (cursor === null || !winner || toMs <= cursor) {
      return;
    }
    slices.push({
      sessionId: winner.id,
      bookId: winner.bookId,
      startMs: cursor,
      endMs: toMs,
      seconds: Math.floor((toMs - cursor) / 1000),
    });
  }

  for (const event of events) {
    if (cursor !== null && event.ms > cursor) {
      flush(event.ms);
    }
    if (event.kind === "start") {
      active.set(event.session.id, event.session);
    } else {
      active.delete(event.session.id);
    }
    winner = pickWinner();
    cursor = event.ms;
  }

  return slices.filter((s) => s.seconds > 0);
}

/** Build credited intervals from DB rows (legacy completed + checkpointed). */
export function sessionToInterval(row: {
  id: string;
  bookId: string;
  startedAt: Date;
  endedAt: Date | null;
  durationSeconds: number | null;
  lastConfirmedAt: Date | null;
}): SessionIntervalInput | null {
  // Unfinished legacy (never ended, never checkpointed): exclude.
  if (!row.endedAt && !row.lastConfirmedAt) {
    return null;
  }
  let creditedUntil: Date | null = row.lastConfirmedAt;
  if (!creditedUntil && row.endedAt) {
    // Completed historical session without checkpoints — trust endedAt / duration.
    if (row.durationSeconds !== null && row.durationSeconds >= 0) {
      creditedUntil = new Date(row.startedAt.getTime() + row.durationSeconds * 1000);
    } else {
      creditedUntil = row.endedAt;
    }
  }
  if (!creditedUntil || creditedUntil.getTime() <= row.startedAt.getTime()) {
    return null;
  }
  return {
    id: row.id,
    bookId: row.bookId,
    startedAt: row.startedAt,
    creditedUntil,
  };
}

export type DaySeconds = {
  date: string;
  browserSeconds: number;
  paperSeconds: number;
  totalSeconds: number;
  byBook: Map<
    string,
    {
      browserSeconds: number;
      paperSeconds: number;
    }
  >;
};

/**
 * Split browser slices across calendar midnights in `timeZone`, then add paper logs
 * on their logged calendar date (paper has no interval overlap detection).
 */
export function aggregateByCalendarDay(
  slices: Array<CreditedSlice>,
  paperLogs: Array<PaperLogInput>,
  timeZone: string,
): Map<string, DaySeconds> {
  const days = new Map<string, DaySeconds>();

  function ensure(date: string): DaySeconds {
    let row = days.get(date);
    if (!row) {
      row = {
        date,
        browserSeconds: 0,
        paperSeconds: 0,
        totalSeconds: 0,
        byBook: new Map(),
      };
      days.set(date, row);
    }
    return row;
  }

  function addBrowser(date: string, bookId: string, seconds: number) {
    if (seconds <= 0) {
      return;
    }
    const day = ensure(date);
    day.browserSeconds += seconds;
    day.totalSeconds += seconds;
    const book = day.byBook.get(bookId) ?? { browserSeconds: 0, paperSeconds: 0 };
    book.browserSeconds += seconds;
    day.byBook.set(bookId, book);
  }

  for (const slice of slices) {
    let cursor = slice.startMs;
    const end = slice.endMs;
    while (cursor < end) {
      const date = calendarDateInZone(new Date(cursor), timeZone);
      const [ys, ms, ds] = date.split("-");
      const y = Number(ys);
      const m = Number(ms);
      const d = Number(ds);
      const nextDate = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
      const nextMidnight = zonedMidnightUtc(nextDate, timeZone).getTime();
      const segmentEnd = Math.min(end, nextMidnight);
      addBrowser(date, slice.bookId, Math.floor((segmentEnd - cursor) / 1000));
      cursor = segmentEnd;
    }
  }

  for (const log of paperLogs) {
    const minutes = log.minutes ?? 0;
    if (minutes <= 0) {
      continue;
    }
    const seconds = minutes * 60;
    const date = calendarDateInZone(log.loggedAt, timeZone);
    const day = ensure(date);
    day.paperSeconds += seconds;
    day.totalSeconds += seconds;
    const book = day.byBook.get(log.bookId) ?? { browserSeconds: 0, paperSeconds: 0 };
    book.paperSeconds += seconds;
    day.byBook.set(log.bookId, book);
  }

  return days;
}

export function computeStreaks(
  dayTotals: Map<string, number>,
  today: string,
): { currentStreak: number; longestStreak: number } {
  const dates = [...dayTotals.keys()].filter((d) => (dayTotals.get(d) ?? 0) >= STREAK_MIN_SECONDS).sort();
  let longest = 0;
  let run = 0;
  let prev: string | null = null;
  for (const date of dates) {
    if (prev && nextDay(prev) === date) {
      run += 1;
    } else {
      run = 1;
    }
    longest = Math.max(longest, run);
    prev = date;
  }

  // Current streak may end today or yesterday.
  const yesterday = prevDay(today);
  let current = 0;
  let cursor: string | null = null;
  if ((dayTotals.get(today) ?? 0) >= STREAK_MIN_SECONDS) {
    cursor = today;
  } else if ((dayTotals.get(yesterday) ?? 0) >= STREAK_MIN_SECONDS) {
    cursor = yesterday;
  }
  while (cursor && (dayTotals.get(cursor) ?? 0) >= STREAK_MIN_SECONDS) {
    current += 1;
    cursor = prevDay(cursor);
  }

  return { currentStreak: current, longestStreak: longest };
}

function nextDay(dateStr: string): string {
  const [ys, ms, ds] = dateStr.split("-");
  const y = Number(ys);
  const m = Number(ms);
  const d = Number(ds);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

function prevDay(dateStr: string): string {
  const [ys, ms, ds] = dateStr.split("-");
  const y = Number(ys);
  const m = Number(ms);
  const d = Number(ds);
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
}

export { STREAK_MIN_SECONDS };
