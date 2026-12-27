import { createHash } from "node:crypto";
import { prisma } from "../db.js";
import type { ReviewFrequency } from "../generated/prisma/client.js";
import { calendarDateInZone, normalizeTimeZone } from "./timezone.js";

/** Cards per day (D123). */
export const DAILY_REVIEW_SIZE = 5;
/** After this many days a highlight is as likely to come back as one never shown. */
export const REVIEW_REST_DAYS = 30;
/** "Less from this book": about a quarter of its usual chance. */
export const LESS_FACTOR = 0.25;
/** A huge collection is sampled evenly first, so picking never loads every highlight. */
const MAX_CANDIDATES = 5000;

export type ReviewCandidate = {
  id: string;
  /** `YYYY-MM-DD` in the reader's timezone, or null when never shown. */
  lastShownOn: string | null;
  frequency: ReviewFrequency;
};

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

/**
 * Chance of one highlight, relative to the others. Every highlight starts equal, which gives each
 * book its share of the reader's highlights. One shown lately drops to almost nothing and recovers
 * over a month.
 */
export function reviewWeight(candidate: ReviewCandidate, today: string): number {
  if (candidate.frequency === "never") {
    return 0;
  }
  const book = candidate.frequency === "less" ? LESS_FACTOR : 1;
  if (!candidate.lastShownOn) {
    return book;
  }
  // Travelling west can make the last shown day look like tomorrow
  const days = Math.max(1, daysBetween(candidate.lastShownOn, today));
  return book * Math.min(1, (days / REVIEW_REST_DAYS) ** 2);
}

/** Weighted draw without repeats (Efraimidis-Spirakis): the smallest `-ln(u) / weight` win. */
export function pickForReview(
  candidates: Array<ReviewCandidate>,
  today: string,
  random: () => number = Math.random,
): Array<string> {
  return candidates
    .flatMap((candidate) => {
      const weight = reviewWeight(candidate, today);
      return weight > 0 ? [{ id: candidate.id, key: -Math.log(1 - random()) / weight }] : [];
    })
    .toSorted((a, b) => a.key - b.key)
    .slice(0, DAILY_REVIEW_SIZE)
    .map(({ id }) => id);
}

/** Mixes the books, in the same order on every device all day. */
export function reviewOrderKey(day: string, id: string): string {
  return createHash("sha256").update(`${day}:${id}`).digest("hex");
}

/** A `DATE` column holds a plain calendar day; Prisma reads it as midnight UTC. */
const toDateColumn = (day: string) => new Date(`${day}T00:00:00.000Z`);

export type ReviewCard = {
  id: string;
  bookId: string;
  position: unknown;
  textSnapshot: string;
  color: string;
  createdAt: Date;
  favourite: boolean;
  /** Already kept today, on this or another device. */
  kept: boolean;
  book: { id: string; title: string; author: string | null; reviewFrequency: ReviewFrequency };
  notes: Array<{ id: string; body: string }>;
};

export type DailyReview = {
  date: string;
  /** False when the reader has no highlights at all. */
  hasHighlights: boolean;
  /** How many were picked today, including any discarded since. */
  pickedCount: number;
  cards: Array<ReviewCard>;
};

/** Today's cards. The first visit of the day picks them; later visits read the same ones. */
export async function getDailyReview(userId: string, now = new Date()): Promise<DailyReview> {
  const account = await prisma.user.findUnique({
    where: { id: userId },
    select: { readingTimezone: true },
  });
  const date = calendarDateInZone(now, normalizeTimeZone(account?.readingTimezone));

  let pickedCount = await countPicked(userId, date);
  if (pickedCount === 0) {
    pickedCount = await pickToday(userId, date);
  }
  if (pickedCount === 0) {
    const any = await prisma.highlight.findFirst({
      where: { userId, deletedAt: null },
      select: { id: true },
    });
    return { date, hasHighlights: any !== null, pickedCount: 0, cards: [] };
  }

  const rows = await prisma.highlight.findMany({
    where: {
      userId,
      reviewLastShownOn: toDateColumn(date),
      reviewDiscarded: false,
      deletedAt: null,
      book: { userId, reviewFrequency: { not: "never" } },
    },
    select: { ...highlightWithContext(userId), reviewKept: true },
  });
  const order = new Map(rows.map((row) => [row.id, reviewOrderKey(date, row.id)]));
  return {
    date,
    hasHighlights: true,
    pickedCount,
    cards: rows
      .toSorted((a, b) => (order.get(a.id)! < order.get(b.id)! ? -1 : 1))
      .map(({ reviewKept, ...row }) => ({ ...row, kept: reviewKept })),
  };
}

/** Notes shown under one highlight. More than this on one passage stays in the book. */
const NOTES_PER_HIGHLIGHT = 10;

/** A highlight with its book and attached notes, as the review and the Highlights page show it. */
export function highlightWithContext(userId: string) {
  return {
    id: true,
    bookId: true,
    position: true,
    textSnapshot: true,
    color: true,
    createdAt: true,
    favourite: true,
    book: { select: { id: true, title: true, author: true, reviewFrequency: true } },
    notes: {
      where: { userId, deletedAt: null },
      orderBy: { createdAt: "asc" },
      take: NOTES_PER_HIGHLIGHT,
      select: { id: true, body: true },
    },
  } as const;
}

function countPicked(userId: string, date: string): Promise<number> {
  return prisma.highlight.count({ where: { userId, reviewLastShownOn: toDateColumn(date) } });
}

/** Picks once: the row lock makes a second device wait, then find the first one's choice. */
async function pickToday(userId: string, date: string): Promise<number> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId}::uuid FOR UPDATE`;
    const picked = await tx.highlight.count({
      where: { userId, reviewLastShownOn: toDateColumn(date) },
    });
    if (picked > 0) {
      return picked;
    }

    const candidates = await tx.$queryRaw<Array<ReviewCandidate>>`
      SELECT h."id",
             to_char(h."reviewLastShownOn", 'YYYY-MM-DD') AS "lastShownOn",
             b."reviewFrequency"::text AS "frequency"
      FROM "Highlight" h
      JOIN "Book" b ON b."id" = h."bookId" AND b."userId" = h."userId"
      WHERE h."userId" = ${userId}::uuid
        AND h."deletedAt" IS NULL
        AND NOT h."reviewDiscarded"
        AND b."reviewFrequency" <> 'never'
      ORDER BY random()
      LIMIT ${MAX_CANDIDATES}
    `;
    const ids = pickForReview(candidates, date);
    if (ids.length === 0) {
      return 0;
    }
    // Raw, so being shown doesn't count as an edit of the highlight (`updatedAt`)
    return tx.$executeRaw`
      UPDATE "Highlight"
      SET "reviewLastShownOn" = ${date}::date,
          "reviewTimesShown" = "reviewTimesShown" + 1,
          "reviewKept" = false
      WHERE "userId" = ${userId}::uuid AND "id" = ANY(${ids}::uuid[])
    `;
  });
}
