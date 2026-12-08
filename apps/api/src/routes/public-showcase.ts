import { Router } from "express";
import { rateLimit, ipKeyGenerator } from "express-rate-limit";
import { prisma } from "../db.js";
import { AppError } from "../errors.js";
import { normalizeShowcaseUsername } from "../services/showcase-username.js";

export const publicShowcaseRouter = Router();

const publicGetLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => ipKeyGenerator(req.ip ?? "unknown"),
  message: { error: { code: "RATE_LIMITED", message: "Too many requests. Slow down a little." } },
});

/**
 * GET /public/showcase/:username — no auth (D095).
 * Books + progress only; highlights stay private (D006 amended 2026-12-08).
 */
publicShowcaseRouter.get("/:username", publicGetLimiter, async (req, res) => {
  const username = normalizeShowcaseUsername(String(req.params.username ?? ""));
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
    },
  });
  if (!profile || !profile.showcaseUsername) {
    throw new AppError(404, "SHOWCASE_NOT_FOUND", "That showcase wasn't found.");
  }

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

  res.json({
    profile: {
      username: profile.showcaseUsername,
      displayName: profile.name,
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
