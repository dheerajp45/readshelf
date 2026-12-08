import { Router } from "express";
import { z } from "zod";
import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../db.js";
import { AppError } from "../errors.js";
import { mutationLimiter } from "../middleware/rate-limit.js";
import { currentUser, requireSession } from "../middleware/session.js";
import { nextSyncVersion } from "../services/sync.js";

export const settingsRouter = Router();
settingsRouter.use(requireSession);

const preferencesSchema = z.record(z.string(), z.unknown());

const settingsSelect = {
  id: true,
  bookId: true,
  preferences: true,
  syncVersion: true,
  updatedAt: true,
} as const;

/** GET /settings/reading — global defaults (D026). */
settingsRouter.get("/reading", async (req, res) => {
  const user = currentUser(req);
  const row = await prisma.readingSettings.findFirst({
    where: { userId: user.id, bookId: null, deletedAt: null },
    select: settingsSelect,
  });
  res.json({ settings: row });
});

/** PUT /settings/reading — upsert global defaults. */
settingsRouter.put("/reading", mutationLimiter, async (req, res) => {
  const user = currentUser(req);
  const body = z.object({ preferences: preferencesSchema }).parse(req.body);
  const preferences = body.preferences as Prisma.InputJsonValue;

  const settings = await prisma.$transaction(async (tx) => {
    const syncVersion = await nextSyncVersion(tx, user.id);
    const existing = await tx.readingSettings.findFirst({
      where: { userId: user.id, bookId: null },
    });
    if (existing) {
      return tx.readingSettings.update({
        where: { id: existing.id },
        data: { preferences, syncVersion, deletedAt: null },
        select: settingsSelect,
      });
    }
    return tx.readingSettings.create({
      data: {
        userId: user.id,
        bookId: null,
        preferences,
        syncVersion,
      },
      select: settingsSelect,
    });
  });

  res.json({ settings });
});

export const bookSettingsRouter = Router({ mergeParams: true });
bookSettingsRouter.use(requireSession);

function param(req: { params: Record<string, string | Array<string> | undefined> }, name: string) {
  const v = req.params[name];
  return Array.isArray(v) ? v[0] : v;
}

/** GET /books/:bookId/settings — per-book override. */
bookSettingsRouter.get("/settings", async (req, res) => {
  const user = currentUser(req);
  const bookId = z.string().uuid().parse(param(req, "bookId"));
  const book = await prisma.book.findFirst({
    where: { id: bookId, userId: user.id },
    select: { id: true },
  });
  if (!book) {throw new AppError(404, "BOOK_NOT_FOUND", "This book isn't in your library.");}

  const row = await prisma.readingSettings.findFirst({
    where: { userId: user.id, bookId, deletedAt: null },
    select: settingsSelect,
  });
  res.json({ settings: row });
});

/** PUT /books/:bookId/settings — upsert per-book override. */
bookSettingsRouter.put("/settings", mutationLimiter, async (req, res) => {
  const user = currentUser(req);
  const bookId = z.string().uuid().parse(param(req, "bookId"));
  const body = z.object({ preferences: preferencesSchema }).parse(req.body);
  const preferences = body.preferences as Prisma.InputJsonValue;

  const book = await prisma.book.findFirst({
    where: { id: bookId, userId: user.id },
    select: { id: true },
  });
  if (!book) {throw new AppError(404, "BOOK_NOT_FOUND", "This book isn't in your library.");}

  const settings = await prisma.$transaction(async (tx) => {
    const syncVersion = await nextSyncVersion(tx, user.id);
    const existing = await tx.readingSettings.findFirst({
      where: { userId: user.id, bookId },
    });
    if (existing) {
      return tx.readingSettings.update({
        where: { id: existing.id },
        data: { preferences, syncVersion, deletedAt: null },
        select: settingsSelect,
      });
    }
    return tx.readingSettings.create({
      data: {
        userId: user.id,
        bookId,
        preferences,
        syncVersion,
      },
      select: settingsSelect,
    });
  });

  res.json({ settings });
});
