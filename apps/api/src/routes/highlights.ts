/**
 * Daily review (D123) and the page with every highlight (D125).
 * Review state and favourites aren't part of GET /sync, so these writes don't touch `syncVersion`.
 */
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { AppError } from "../errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { withIdempotency } from "../middleware/idempotency.js";
import { mutationLimiter } from "../middleware/rate-limit.js";
import { currentUser, requireSession } from "../middleware/session.js";
import { getDailyReview, highlightWithContext } from "../services/daily-review.js";
import {
  HIGHLIGHTS_PAGE_SIZE,
  SEARCH_MAX_LENGTH,
  decodeCursor,
  encodeCursor,
  searchWords,
} from "../services/highlight-search.js";

export const highlightsRouter = Router();
highlightsRouter.use(requireSession);

/** GET /review/today — the same cards all day, on every device */
highlightsRouter.get("/review/today", async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  res.json(await getDailyReview(currentUser(req).id));
});

const listQuery = z.object({
  cursor: z.string().max(200).optional(),
  q: z.string().trim().max(SEARCH_MAX_LENGTH).optional(),
  color: z.enum(["yellow", "green", "blue", "pink"]).optional(),
  bookId: z.uuid().optional(),
  favourite: z.literal("true").optional(),
});

/** GET /highlights — every book, newest first, in pages */
highlightsRouter.get("/highlights", async (req, res) => {
  const { id: userId } = currentUser(req);
  const { cursor, q, color, bookId, favourite } = listQuery.parse(req.query);
  if (q?.includes("\u0000")) {
    throw new AppError(400, "VALIDATION_ERROR", "Text can't contain null characters.");
  }

  const conditions: Array<Prisma.HighlightWhereInput> = searchWords(q ?? "").map((word) => {
    const contains = { contains: word, mode: "insensitive" } as const;
    return {
      OR: [
        { textSnapshot: contains },
        { notes: { some: { userId, deletedAt: null, body: contains } } },
      ],
    };
  });
  if (cursor) {
    const { createdAt, id } = decodeCursor(cursor);
    conditions.push({
      createdAt: { lte: createdAt },
      OR: [{ createdAt: { lt: createdAt } }, { id: { lt: id } }],
    });
  }

  const rows = await prisma.highlight.findMany({
    where: {
      userId,
      deletedAt: null,
      ...(color ? { color } : {}),
      ...(bookId ? { bookId } : {}),
      ...(favourite ? { favourite: true } : {}),
      AND: conditions,
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    // One extra row tells whether there is another page
    take: HIGHLIGHTS_PAGE_SIZE + 1,
    select: highlightWithContext(userId),
  });
  const highlights = rows.slice(0, HIGHLIGHTS_PAGE_SIZE);
  const last = highlights.at(-1);

  res.setHeader("Cache-Control", "private, no-store");
  res.json({
    highlights,
    nextCursor: rows.length > HIGHLIGHTS_PAGE_SIZE && last ? encodeCursor(last) : null,
  });
});

/** GET /highlights/books — books that have highlights, for the page's book filter */
highlightsRouter.get("/highlights/books", async (req, res) => {
  const { id: userId } = currentUser(req);
  const books = await prisma.book.findMany({
    where: { userId, highlights: { some: { userId, deletedAt: null } } },
    orderBy: [{ title: "asc" }, { id: "asc" }],
    select: {
      id: true,
      title: true,
      reviewFrequency: true,
      _count: { select: { highlights: { where: { userId, deletedAt: null } } } },
    },
  });
  res.setHeader("Cache-Control", "private, no-store");
  res.json({
    books: books.map(({ _count, ...book }) => ({ ...book, highlightCount: _count.highlights })),
  });
});

const REVIEW_ACTIONS = {
  keep: { reviewKept: true },
  discard: { reviewDiscarded: true },
  /** Undo of discard */
  restore: { reviewDiscarded: false },
  favourite: { favourite: true },
  unfavourite: { favourite: false },
} as const;

/** POST /highlights/:id/review — one card action. The answer holds no text (saved for retries, D121). */
highlightsRouter.post("/highlights/:id/review", mutationLimiter, withIdempotency, async (req, res) => {
  const { id: userId } = currentUser(req);
  const { action } = z
    .object({ action: z.enum(["keep", "discard", "restore", "favourite", "unfavourite"]) })
    .parse(req.body);
  const id = z.uuid().safeParse(req.params.id);

  const [highlight] = id.success
    ? await prisma.highlight.updateManyAndReturn({
        where: { id: id.data, userId, deletedAt: null },
        data: REVIEW_ACTIONS[action],
        select: { id: true, favourite: true, reviewDiscarded: true, reviewKept: true },
      })
    : [];
  if (!highlight) {
    throw new AppError(404, "HIGHLIGHT_NOT_FOUND", "That highlight wasn't found.");
  }
  res.json({
    highlight: {
      id: highlight.id,
      favourite: highlight.favourite,
      discarded: highlight.reviewDiscarded,
      kept: highlight.reviewKept,
    },
  });
});

/** PUT /books/:bookId/review-frequency — less, never, or back to normal */
highlightsRouter.put(
  "/books/:bookId/review-frequency",
  mutationLimiter,
  withIdempotency,
  async (req, res) => {
    const { id: userId } = currentUser(req);
    const { frequency } = z
      .object({ frequency: z.enum(["normal", "less", "never"]) })
      .parse(req.body);
    const id = z.uuid().safeParse(req.params.bookId);

    const [book] = id.success
      ? await prisma.book.updateManyAndReturn({
          where: { id: id.data, userId },
          data: { reviewFrequency: frequency },
          select: { id: true, reviewFrequency: true },
        })
      : [];
    if (!book) {
      throw new AppError(404, "BOOK_NOT_FOUND", "This book isn't in your library.");
    }
    res.json({ book });
  },
);
