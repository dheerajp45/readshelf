import { prisma } from "../db.js";
import {
  aggregateByCalendarDay,
  attributeOverlappingIntervals,
  sessionToInterval,
} from "./reading-activity.js";
import type { DaySeconds, SessionIntervalInput } from "./reading-activity.js";

export type ActivitySessionRow = Parameters<typeof sessionToInterval>[0];
export type ActivityPaperRow = { bookId: string; loggedAt: Date; minutes: number | null };

/** One aggregation pass for a user's sessions + paper logs (D109). */
export function buildDayMapFromRows(
  sessions: Array<ActivitySessionRow>,
  paperLogs: Array<ActivityPaperRow>,
  timeZone: string,
): Map<string, DaySeconds> {
  const intervals = sessions.flatMap((session): Array<SessionIntervalInput> => {
    const interval = sessionToInterval(session);
    return interval ? [interval] : [];
  });
  return aggregateByCalendarDay(attributeOverlappingIntervals(intervals), paperLogs, timeZone);
}

/** Rows that touch `range`, or everything when no range is given. */
export async function loadActivityRows(
  userId: string,
  range?: { start: Date; end: Date },
): Promise<{ sessions: Array<ActivitySessionRow>; paperLogs: Array<ActivityPaperRow> }> {
  const [sessions, paperLogs] = await Promise.all([
    prisma.readingSession.findMany({
      where: {
        userId,
        ...(range && {
          startedAt: { lt: range.end },
          OR: [{ lastConfirmedAt: { gt: range.start } }, { endedAt: { gt: range.start } }],
        }),
      },
      select: {
        id: true,
        bookId: true,
        startedAt: true,
        endedAt: true,
        durationSeconds: true,
        lastConfirmedAt: true,
      },
    }),
    prisma.offlineLog.findMany({
      where: {
        userId,
        minutes: { not: null, gt: 0 },
        ...(range && { loggedAt: { gte: range.start, lt: range.end } }),
      },
      select: { bookId: true, loggedAt: true, minutes: true },
    }),
  ]);
  return { sessions, paperLogs };
}
