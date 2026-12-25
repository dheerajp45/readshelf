import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../db.js";
import { AppError } from "../../errors.js";
import { mutationLimiter } from "../../middleware/rate-limit.js";
import { currentUser } from "../../middleware/session.js";
import { deleteBook } from "../../services/books.js";
import { coverUrl } from "../../services/covers.js";
import { DOWNLOAD_URL_TTL_SECONDS } from "../../services/limits.js";
import { presignDownload } from "../../storage.js";
import { bookReaderSelect, bookSelect, ensureStorage, findOwnedBook, idParam } from "./shared.js";

/** The library list, book details, sharing, and removing a book. */
export const libraryRouter = Router();

// ---------- GET /books — the library ----------

libraryRouter.get("/", async (req, res) => {
  const user = currentUser(req);
  const rows = await prisma.book.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    select: {
      ...bookSelect,
      coverStorageKey: true,
      progress: { select: { percentComplete: true, currentPosition: true, updatedAt: true } },
    },
  });
  const books = await Promise.all(
    rows.map(async ({ progress, coverStorageKey, ...book }) => ({
      hasCover: Boolean(coverStorageKey),
      // Signed here, so the library needs one request instead of one per cover
      coverUrl: await coverUrl(coverStorageKey),
      ...book,
      percentComplete: progress?.percentComplete ?? 0,
      currentPosition: progress?.currentPosition ?? null,
      progressUpdatedAt: progress?.updatedAt ?? null,
    })),
  );
  res.json({ books });
});

// ---------- GET /books/:id ----------

libraryRouter.get("/:id", async (req, res) => {
  const user = currentUser(req);
  const { coverStorageKey, ...book } = await findOwnedBook(user.id, idParam(req.params.id), { ...bookReaderSelect, coverStorageKey: true });
  res.json({ book: { ...book, hasCover: Boolean(coverStorageKey) } });
});
// ---------- PATCH /books/:id/showcase — per-book opt-in (D095) ----------

libraryRouter.patch("/:id/showcase", mutationLimiter, async (req, res) => {
  const user = currentUser(req);
  const body = z.object({ visible: z.boolean() }).parse(req.body);
  const existing = await findOwnedBook(user.id, idParam(req.params.id));

  const book = await prisma.book.update({
    where: { id: existing.id },
    data: { showcaseVisible: body.visible },
    select: {
      id: true,
      title: true,
      author: true,
      format: true,
      showcaseVisible: true,
      progress: { select: { percentComplete: true } },
    },
  });

  res.json({
    book: {
      id: book.id,
      title: book.title,
      author: book.author,
      format: book.format,
      showcaseVisible: book.showcaseVisible,
      percentComplete: book.progress?.percentComplete ?? 0,
    },
  });
});

// ---------- PATCH /books/:id — edit title / author (D033) ----------

const patchBody = z
  .object({
    title: z.string().trim().min(1, "Title can't be empty.").max(300).optional(),
    author: z.string().trim().max(300).nullable().optional(),
  })
  .refine((v) => v.title !== undefined || v.author !== undefined, "Nothing to change.");

libraryRouter.patch("/:id", mutationLimiter, async (req, res) => {
  const user = currentUser(req);
  const body = patchBody.parse(req.body);
  const existing = await findOwnedBook(user.id, idParam(req.params.id));

  const book = await prisma.book.update({
    where: { id: existing.id },
    data: {
      ...(body.title !== undefined && { title: body.title }),
      ...(body.author !== undefined && { author: body.author || null }),
    },
    select: bookSelect,
  });
  res.json({ book });
});

// ---------- DELETE /books/:id (D032) ----------

libraryRouter.delete("/:id", mutationLimiter, async (req, res) => {
  const user = currentUser(req);
  const deleted = await deleteBook(user.id, idParam(req.params.id));
  if (!deleted) {throw new AppError(404, "BOOK_NOT_FOUND", "This book isn't in your library.");}
  res.status(204).end();
});

// ---------- GET /books/:id/file-url — short-lived download link (D085) ----------

libraryRouter.get("/:id/file-url", async (req, res) => {
  const user = currentUser(req);
  ensureStorage();
  const book = await prisma.book.findFirst({
    where: { id: idParam(req.params.id), userId: user.id },
    select: { storageKey: true, byteSize: true, format: true },
  });
  if (!book) {throw new AppError(404, "BOOK_NOT_FOUND", "This book isn't in your library.");}

  const url = await presignDownload(book.storageKey, DOWNLOAD_URL_TTL_SECONDS);
  res.json({
    url,
    format: book.format,
    byteSize: book.byteSize,
    expiresAt: new Date(Date.now() + DOWNLOAD_URL_TTL_SECONDS * 1000),
  });
});
