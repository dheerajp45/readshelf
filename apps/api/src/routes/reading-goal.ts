/** One reading goal per calendar year, in the account timezone (D129). */

import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { mutationLimiter } from "../middleware/rate-limit.js";
import { currentUser, requireSession } from "../middleware/session.js";
import { buildDayMapFromRows, loadActivityRows } from "../services/activity-rows.js";
import {
  MAX_GOAL_TARGET,
  goalProgress,
  secondsInYear,
  yearOf,
  zonedYearBounds,
} from "../services/reading-goal.js";
import type { GoalKind } from "../services/reading-goal.js";
import { calendarDateInZone, normalizeTimeZone } from "../services/timezone.js";

export const readingGoalRouter = Router();
readingGoalRouter.use(requireSession);

async function readerToday(userId: string): Promise<{ timeZone: string; today: string }> {
  const account = await prisma.user.findUnique({
    where: { id: userId },
    select: { readingTimezone: true },
  });
  const timeZone = normalizeTimeZone(account?.readingTimezone);
  return { timeZone, today: calendarDateInZone(new Date(), timeZone) };
}

/** Books first finished, or seconds read (app and paper logs), between the year's two midnights. */
async function amountInYear(
  userId: string,
  kind: GoalKind,
  year: number,
  timeZone: string,
): Promise<number> {
  const { start, end } = zonedYearBounds(year, timeZone);
  if (kind === "books") {
    return prisma.book.count({ where: { userId, finishedAt: { gte: start, lt: end } } });
  }
  const { sessions, paperLogs } = await loadActivityRows(userId, { start, end });
  return secondsInYear(buildDayMapFromRows(sessions, paperLogs, timeZone), year);
}

async function currentGoal(userId: string) {
  const { timeZone, today } = await readerToday(userId);
  const year = yearOf(today);
  const goal = await prisma.readingGoal.findUnique({
    where: { userId_year: { userId, year } },
    select: { kind: true, target: true, createdAt: true },
  });
  if (!goal) {
    return { year, goal: null, progress: null };
  }
  const { createdAt, ...shown } = goal;
  const amount = await amountInYear(userId, goal.kind, year, timeZone);
  // The pace starts on the day the goal was set, not on 1 January (D129, owner 2026-12-27)
  const startDay = calendarDateInZone(createdAt, timeZone);
  return { year, goal: shown, progress: goalProgress({ ...shown, amount, today, startDay }) };
}

/** GET /activity/goal — this year's goal and how far along it is */
readingGoalRouter.get("/", async (req, res) => {
  const user = currentUser(req);
  res.setHeader("Cache-Control", "private, no-store");
  res.json(await currentGoal(user.id));
});

const goalBody = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("books"), target: z.number().int().min(1).max(MAX_GOAL_TARGET.books) }),
  z.object({ kind: z.literal("hours"), target: z.number().int().min(1).max(MAX_GOAL_TARGET.hours) }),
]);

/** PUT /activity/goal — set or change this year's goal. Sending it twice leaves the same goal. */
readingGoalRouter.put("/", mutationLimiter, async (req, res) => {
  const user = currentUser(req);
  const { kind, target } = goalBody.parse(req.body);
  const year = yearOf((await readerToday(user.id)).today);
  await prisma.readingGoal.upsert({
    where: { userId_year: { userId: user.id, year } },
    create: { userId: user.id, year, kind, target },
    update: { kind, target },
  });
  res.json(await currentGoal(user.id));
});

/** DELETE /activity/goal — remove this year's goal; fine when there is none */
readingGoalRouter.delete("/", mutationLimiter, async (req, res) => {
  const user = currentUser(req);
  const year = yearOf((await readerToday(user.id)).today);
  await prisma.readingGoal.deleteMany({ where: { userId: user.id, year } });
  res.status(204).end();
});
