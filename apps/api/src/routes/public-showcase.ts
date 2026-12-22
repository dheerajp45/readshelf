import { Router } from "express";
import { rateLimit, ipKeyGenerator } from "express-rate-limit";
import { z } from "zod";
import { prisma } from "../db.js";
import { AppError } from "../errors.js";
import {
  aggregateByCalendarDay,
  attributeOverlappingIntervals,
  sessionToInterval,
} from "../services/reading-activity.js";
import { normalizeShowcaseUsername } from "../services/showcase-username.js";
import {
  addCalendarDays,
  calendarDateInZone,
  isValidCalendarDate,
  listCalendarDays,
  normalizeTimeZone,
  zonedDayBounds,
} from "../services/timezone.js";

export const publicShowcaseRouter = Router();

const publicGetLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => ipKeyGenerator(req.ip ?? "unknown"),
  message: { error: { code: "RATE_LIMITED", message: "Too many requests. Slow down a little." } },
});

const dayParam = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

async function findPublicProfile(usernameRaw: string) {
  const username = normalizeShowcaseUsername(usernameRaw);
  if (!username) {
    throw new AppError(404, "SHOWCASE_NOT_FOUND", "That showcase wasn't found.");
  }
  const profile = await prisma.user.findFirst({
    where: {
      showcaseUsername: username,
      showcaseEnabled: true,
      disabledAt: null,
    },
    select: {
      id: true,
      name: true,
      showcaseUsername: true,
      readingTimezone: true,
      shareReadingActivity: true,
    },
  });
  if (!profile || !profile.showcaseUsername) {
    throw new AppError(404, "SHOWCASE_NOT_FOUND", "That showcase wasn't found.");
  }
  return profile;
}

/**
 * GET /public/showcase/:username — no auth (D095).
 * Books + progress only; highlights stay private (D006 amended 2026-12-08).
 * Cache-Control: no store so activity gating changes apply immediately (D109).
 */
publicShowcaseRouter.get("/:username", publicGetLimiter, async (req, res) => {
  const profile = await findPublicProfile(String(req.params.username ?? ""));

  const books = await prisma.book.findMany({
    where: { userId: profile.id, showcaseVisible: true },
    orderBy: { title: "asc" },
    select: {
      id: true,
      title: true,
      author: true,
      format: true,
      progress: { select: { percentComplete: true } },
    },
  });

  res.setHeader("Cache-Control", "no-store");
  res.json({
    profile: {
      username: profile.showcaseUsername,
      displayName: profile.name,
      shareReadingActivity: profile.shareReadingActivity,
    },
    books: books.map((b) => ({
      id: b.id,
      title: b.title,
      author: b.author,
      format: b.format,
      percentComplete: b.progress?.percentComplete ?? 0,
    })),
  });
});

/** GET /public/showcase/:username/activity — heatmap; gated by shareReadingActivity (D109). */
publicShowcaseRouter.get("/:username/activity", publicGetLimiter, async (req, res) => {
  const profile = await findPublicProfile(String(req.params.username ?? ""));
  if (!profile.shareReadingActivity) {
    throw new AppError(404, "ACTIVITY_NOT_SHARED", "This reader isn't sharing activity.");
  }

  const timeZone = normalizeTimeZone(profile.readingTimezone);
  const today = calendarDateInZone(new Date(), timeZone);
  const fromDate = addCalendarDays(today, -364);
  const { start } = zonedDayBounds(fromDate, timeZone);
  const { end } = zonedDayBounds(today, timeZone);

  const [sessions, paperLogs] = await Promise.all([
    prisma.readingSession.findMany({
      where: {
        userId: profile.id,
        startedAt: { lt: end },
        OR: [
          { lastConfirmedAt: { gt: start } },
          { endedAt: { gt: start } },
          { endedAt: null, lastConfirmedAt: { not: null } },
        ],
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
        userId: profile.id,
        loggedAt: { gte: start, lt: end },
        minutes: { not: null, gt: 0 },
      },
      select: { bookId: true, loggedAt: true, minutes: true },
    }),
  ]);

  const intervals: Array<NonNullable<ReturnType<typeof sessionToInterval>>> = [];
  for (const session of sessions) {
    const interval = sessionToInterval(session);
    if (interval) {
      intervals.push(interval);
    }
  }
  const slices = attributeOverlappingIntervals(intervals);
  const dayMap = aggregateByCalendarDay(slices, paperLogs, timeZone);

  res.setHeader("Cache-Control", "no-store");
  res.json({
    timezone: timeZone,
    heatmap: {
      from: fromDate,
      to: today,
      days: listCalendarDays(fromDate, today).map((date) => ({
        date,
        seconds: dayMap.get(date)?.totalSeconds ?? 0,
      })),
    },
  });
});

/** GET /public/showcase/:username/activity/days/:date — redacted day breakdown (D109). */
publicShowcaseRouter.get(
  "/:username/activity/days/:date",
  publicGetLimiter,
  async (req, res) => {
    const profile = await findPublicProfile(String(req.params.username ?? ""));
    if (!profile.shareReadingActivity) {
      throw new AppError(404, "ACTIVITY_NOT_SHARED", "This reader isn't sharing activity.");
    }
    const parsedDate = dayParam.safeParse(String(req.params.date ?? ""));
    if (!parsedDate.success || !isValidCalendarDate(parsedDate.data)) {
      throw new AppError(400, "INVALID_DATE", "Use a valid calendar date like 2026-01-15.");
    }
    const date = parsedDate.data;
    const timeZone = normalizeTimeZone(profile.readingTimezone);
    const { start, end } = zonedDayBounds(date, timeZone);

    const [sessions, paperLogs, visibleBooks] = await Promise.all([
      prisma.readingSession.findMany({
        where: {
          userId: profile.id,
          startedAt: { lt: end },
          OR: [
            { lastConfirmedAt: { gt: start } },
            { endedAt: { gt: start } },
            { endedAt: null, lastConfirmedAt: { not: null } },
          ],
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
          userId: profile.id,
          loggedAt: { gte: start, lt: end },
          minutes: { not: null, gt: 0 },
        },
        select: { bookId: true, loggedAt: true, minutes: true },
      }),
      prisma.book.findMany({
        where: { userId: profile.id, showcaseVisible: true },
        select: { id: true, title: true },
      }),
    ]);

    const visibleIds = new Set(visibleBooks.map((b) => b.id));
    const titleById = new Map(visibleBooks.map((b) => [b.id, b.title]));
    const intervals: Array<NonNullable<ReturnType<typeof sessionToInterval>>> = [];
    for (const session of sessions) {
      const interval = sessionToInterval(session);
      if (interval) {
        intervals.push(interval);
      }
    }
    const slices = attributeOverlappingIntervals(intervals);
    const dayMap = aggregateByCalendarDay(slices, paperLogs, timeZone);
    const day = dayMap.get(date);

    let privateBrowser = 0;
    let privatePaper = 0;
    const publicBooks: Array<{
      title: string;
      browserSeconds: number;
      paperSeconds: number;
      totalSeconds: number;
    }> = [];

    if (day) {
      for (const [bookId, row] of day.byBook) {
        if (visibleIds.has(bookId)) {
          publicBooks.push({
            title: titleById.get(bookId) ?? "Book",
            browserSeconds: row.browserSeconds,
            paperSeconds: row.paperSeconds,
            totalSeconds: row.browserSeconds + row.paperSeconds,
          });
        } else {
          privateBrowser += row.browserSeconds;
          privatePaper += row.paperSeconds;
        }
      }
    }

    publicBooks.sort((a, b) => a.title.localeCompare(b.title));

    const entries = [...publicBooks];
    if (privateBrowser + privatePaper > 0) {
      entries.push({
        title: "Private books",
        browserSeconds: privateBrowser,
        paperSeconds: privatePaper,
        totalSeconds: privateBrowser + privatePaper,
      });
    }

    res.setHeader("Cache-Control", "no-store");
    res.json({
      date,
      timezone: timeZone,
      totalSeconds: day?.totalSeconds ?? 0,
      entries,
    });
  },
);
