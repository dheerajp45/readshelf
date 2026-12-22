/**
 * Private reading activity summary / day detail / settings (D109).
 */

import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { AppError } from "../errors.js";
import { currentUser, requireSession } from "../middleware/session.js";
import { mutationLimiter } from "../middleware/rate-limit.js";
import {
  aggregateByCalendarDay,
  attributeOverlappingIntervals,
  computeStreaks,
  sessionToInterval,
} from "../services/reading-activity.js";
import type { DaySeconds } from "../services/reading-activity.js";
import { buildActivityBooks } from "../services/reading-analytics.js";
import {
  addCalendarDays,
  calendarDateInZone,
  isValidCalendarDate,
  isValidTimeZone,
  listCalendarDays,
  normalizeTimeZone,
  weekBoundsContaining,
} from "../services/timezone.js";

export const activityRouter = Router();
activityRouter.use(requireSession);

const dayParam = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

async function loadUserActivityContext(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { readingTimezone: true, shareReadingActivity: true, showcaseEnabled: true },
  });
  if (!user) {
    throw new AppError(401, "UNAUTHORIZED", "Please sign in again.");
  }
  return user;
}

type SessionSelect = {
  id: string;
  bookId: string;
  startedAt: Date;
  endedAt: Date | null;
  durationSeconds: number | null;
  lastConfirmedAt: Date | null;
};

type PaperSelect = {
  bookId: string;
  loggedAt: Date;
  minutes: number | null;
};

/** One aggregation pass for a user's sessions + paper logs (D109). */
export function buildDayMapFromRows(
  sessions: Array<SessionSelect>,
  paperLogs: Array<PaperSelect>,
  timeZone: string,
): Map<string, DaySeconds> {
  const intervals: Array<NonNullable<ReturnType<typeof sessionToInterval>>> = [];
  for (const session of sessions) {
    const interval = sessionToInterval(session);
    if (interval) {
      intervals.push(interval);
    }
  }
  const slices = attributeOverlappingIntervals(intervals);
  return aggregateByCalendarDay(slices, paperLogs, timeZone);
}

async function loadAllActivityRows(userId: string): Promise<{
  sessions: Array<SessionSelect>;
  paperLogs: Array<PaperSelect>;
}> {
  const [sessions, paperLogs] = await Promise.all([
    prisma.readingSession.findMany({
      where: { userId },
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
      where: { userId, minutes: { not: null, gt: 0 } },
      select: { bookId: true, loggedAt: true, minutes: true },
    }),
  ]);
  return { sessions, paperLogs };
}

/** GET /activity/summary — totals, streaks, 365-day heatmap from one dataset */
activityRouter.get("/summary", async (req, res) => {
  const user = currentUser(req);
  const account = await loadUserActivityContext(user.id);
  const timeZone = normalizeTimeZone(account.readingTimezone);
  const now = new Date();
  const today = calendarDateInZone(now, timeZone);
  const fromDate = addCalendarDays(today, -364);
  const week = weekBoundsContaining(today, timeZone);

  const { sessions, paperLogs } = await loadAllActivityRows(user.id);
  const dayMap = buildDayMapFromRows(sessions, paperLogs, timeZone);

  let todaySeconds = 0;
  let weekSeconds = 0;
  let allTimeSeconds = 0;
  const dayTotals = new Map<string, number>();

  for (const [date, day] of dayMap) {
    dayTotals.set(date, day.totalSeconds);
    allTimeSeconds += day.totalSeconds;
    if (date === today) {
      todaySeconds = day.totalSeconds;
    }
    if (date >= week.startDate && date <= week.endDate) {
      weekSeconds += day.totalSeconds;
    }
  }

  const { currentStreak, longestStreak } = computeStreaks(dayTotals, today);
  const heatmapDays = listCalendarDays(fromDate, today).map((date) => ({
    date,
    seconds: dayMap.get(date)?.totalSeconds ?? 0,
  }));

  const hasLegacyIncomplete = sessions.some((s) => !s.endedAt && !s.lastConfirmedAt);

  res.json({
    timezone: timeZone,
    today: { date: today, seconds: todaySeconds },
    week: {
      startDate: week.startDate,
      endDate: week.endDate,
      seconds: weekSeconds,
    },
    allTimeSeconds,
    currentStreak,
    longestStreak,
    heatmap: { from: fromDate, to: today, days: heatmapDays },
    trackingNote: hasLegacyIncomplete
      ? "Older reading sessions may be incomplete before reliable check-ins."
      : null,
  });
});

/** GET /activity/days/:date — per-book breakdown for one calendar day */
activityRouter.get("/days/:date", async (req, res) => {
  const user = currentUser(req);
  const parsed = dayParam.safeParse(String(req.params.date ?? ""));
  if (!parsed.success || !isValidCalendarDate(parsed.data)) {
    throw new AppError(400, "INVALID_DATE", "Use a valid calendar date like 2026-01-15.");
  }
  const date = parsed.data;
  const account = await loadUserActivityContext(user.id);
  const timeZone = normalizeTimeZone(account.readingTimezone);
  const { sessions, paperLogs } = await loadAllActivityRows(user.id);
  const dayMap = buildDayMapFromRows(sessions, paperLogs, timeZone);
  const day = dayMap.get(date);

  const bookIds = day ? [...day.byBook.keys()] : [];
  const books =
    bookIds.length === 0
      ? []
      : await prisma.book.findMany({
          where: { userId: user.id, id: { in: bookIds } },
          select: { id: true, title: true, author: true },
        });
  const titleById = new Map(books.map((b) => [b.id, b]));

  res.json({
    date,
    timezone: timeZone,
    totalSeconds: day?.totalSeconds ?? 0,
    browserSeconds: day?.browserSeconds ?? 0,
    paperSeconds: day?.paperSeconds ?? 0,
    books: bookIds.map((id) => {
      const row = day!.byBook.get(id)!;
      const meta = titleById.get(id);
      return {
        bookId: id,
        title: meta?.title ?? "Deleted book",
        author: meta?.author ?? null,
        browserSeconds: row.browserSeconds,
        paperSeconds: row.paperSeconds,
        totalSeconds: row.browserSeconds + row.paperSeconds,
      };
    }),
  });
});

/** GET /activity/books — private saved book progress (D110). */
activityRouter.get("/books", async (req, res) => {
  const user = currentUser(req);
  const books = await prisma.book.findMany({
    where: { userId: user.id },
    select: {
      id: true,
      title: true,
      author: true,
      format: true,
      totalPages: true,
      totalChars: true,
      progress: {
        select: {
          userId: true,
          furthestPosition: true,
          percentComplete: true,
        },
      },
    },
  });

  res.setHeader("Cache-Control", "private, no-store");
  res.json(buildActivityBooks(user.id, books));
});

/** GET /activity/settings */
activityRouter.get("/settings", async (req, res) => {
  const user = currentUser(req);
  const account = await loadUserActivityContext(user.id);
  res.json({
    readingTimezone: account.readingTimezone,
    shareReadingActivity: account.shareReadingActivity,
    showcaseEnabled: account.showcaseEnabled,
  });
});

/** PATCH /activity/settings — timezone and/or public activity opt-in */
activityRouter.patch("/settings", mutationLimiter, async (req, res) => {
  const user = currentUser(req);
  const body = z
    .object({
      readingTimezone: z.string().min(1).max(64).optional(),
      shareReadingActivity: z.boolean().optional(),
    })
    .parse(req.body ?? {});

  if (body.readingTimezone !== undefined && !isValidTimeZone(body.readingTimezone)) {
    throw new AppError(400, "INVALID_TIMEZONE", "That timezone isn't recognized.");
  }

  const account = await loadUserActivityContext(user.id);
  if (body.shareReadingActivity === true && !account.showcaseEnabled) {
    throw new AppError(
      400,
      "SHOWCASE_REQUIRED",
      "Turn on your public showcase before sharing reading activity.",
    );
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      ...(body.readingTimezone !== undefined ? { readingTimezone: body.readingTimezone } : {}),
      ...(body.shareReadingActivity !== undefined
        ? { shareReadingActivity: body.shareReadingActivity }
        : {}),
    },
    select: {
      readingTimezone: true,
      shareReadingActivity: true,
      showcaseEnabled: true,
    },
  });

  res.json({
    readingTimezone: updated.readingTimezone,
    shareReadingActivity: updated.shareReadingActivity,
    showcaseEnabled: updated.showcaseEnabled,
  });
});
