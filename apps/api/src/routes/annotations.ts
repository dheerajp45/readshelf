import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { AppError } from "../errors.js";
import { Prisma } from "../generated/prisma/client.js";
import { idempotencyKeyOf, withIdempotency } from "../middleware/idempotency.js";
import { mutationLimiter } from "../middleware/rate-limit.js";
import { currentUser, requireSession } from "../middleware/session.js";
import { recordEvent } from "../services/events.js";
import {
  MAX_BOOKMARKS_PER_BOOK,
  MAX_HIGHLIGHTS_PER_BOOK,
  MAX_NOTES_PER_BOOK,
  limitReached,
} from "../services/limits.js";
import { nextSyncVersion } from "../services/sync.js";

export const annotationsRouter = Router();
annotationsRouter.use(requireSession);

const highlightColor = z.enum(["yellow", "green", "blue", "pink"]);
const BOOKMARK_LABEL_MAX = 80;

const pdfHighlightPos = z.object({
  page: z.number().int().positive(),
  rects: z
    .array(
      z.object({
        x: z.number(),
        y: z.number(),
        w: z.number(),
        h: z.number(),
      }),
    )
    .max(40)
    .optional(),
});
const epubHighlightPos = z.object({
  cfi: z.string().min(1).max(2000),
  spineIndex: z.number().int().nonnegative().optional(),
});
const positionSchema = z.union([pdfHighlightPos, epubHighlightPos]);

const highlightSelect = {
  id: true,
  bookId: true,
  position: true,
  textSnapshot: true,
  color: true,
  createdAt: true,
  updatedAt: true,
} as const;

const bookmarkSelect = {
  id: true,
  bookId: true,
  position: true,
  label: true,
  createdAt: true,
  updatedAt: true,
} as const;

const noteSelect = {
  id: true,
  bookId: true,
  body: true,
  highlightId: true,
  position: true,
  createdAt: true,
  updatedAt: true,
} as const;

// ---------- Highlights under /books/:bookId/highlights ----------

export const bookAnnotationsRouter = Router({ mergeParams: true });
bookAnnotationsRouter.use(requireSession);

bookAnnotationsRouter.get("/highlights", async (req, res) => {
  const user = currentUser(req);
  const bookId = await ownedBookId(user.id, param(req, "bookId"));
  const highlights = await prisma.highlight.findMany({
    where: { userId: user.id, bookId, deletedAt: null },
    orderBy: { createdAt: "desc" },
    select: highlightSelect,
  });
  res.json({ highlights });
});

bookAnnotationsRouter.post("/highlights", mutationLimiter, withIdempotency, async (req, res) => {
  const user = currentUser(req);
  const bookId = await ownedBookId(user.id, param(req, "bookId"));
  const body = z
    .object({
      position: positionSchema,
      textSnapshot: z.string().trim().min(1).max(2000),
      color: highlightColor.optional().default("yellow"),
    })
    .parse(req.body);

  const highlight = await prisma.$transaction(async (tx) => {
    // Also locks the user row, so the count below can't be raced
    const syncVersion = await nextSyncVersion(tx, user.id);
    if ((await tx.highlight.count({ where: { userId: user.id, bookId, deletedAt: null } })) >= MAX_HIGHLIGHTS_PER_BOOK) {
      throw limitReached("This book has too many highlights. Delete some old ones first.");
    }
    const row = await tx.highlight.create({
      data: {
        userId: user.id,
        bookId,
        position: body.position,
        textSnapshot: body.textSnapshot,
        color: body.color,
        syncVersion,
      },
      select: highlightSelect,
    });
    await recordEvent(
      {
        userId: user.id,
        bookId,
        deviceId: req.deviceId,
        type: "highlight.created",
        payload: { highlightId: row.id, color: row.color },
        idempotencyKey: idempotencyKeyOf(req),
      },
      tx,
    );
    return row;
  });

  res.status(201).json({ highlight });
});

bookAnnotationsRouter.get("/bookmarks", async (req, res) => {
  const user = currentUser(req);
  const bookId = await ownedBookId(user.id, param(req, "bookId"));
  const bookmarks = await prisma.bookmark.findMany({
    where: { userId: user.id, bookId, deletedAt: null },
    orderBy: { createdAt: "desc" },
    select: bookmarkSelect,
  });
  res.json({ bookmarks });
});

bookAnnotationsRouter.post("/bookmarks", mutationLimiter, withIdempotency, async (req, res) => {
  const user = currentUser(req);
  const bookId = await ownedBookId(user.id, param(req, "bookId"));
  const body = z
    .object({
      position: positionSchema,
      label: z.string().trim().max(BOOKMARK_LABEL_MAX).optional().nullable(),
    })
    .parse(req.body);

  const bookmark = await prisma.$transaction(async (tx) => {
    // Also locks the user row, so the count below can't be raced
    const syncVersion = await nextSyncVersion(tx, user.id);
    if ((await tx.bookmark.count({ where: { userId: user.id, bookId, deletedAt: null } })) >= MAX_BOOKMARKS_PER_BOOK) {
      throw limitReached("This book has too many bookmarks. Delete some old ones first.");
    }
    const row = await tx.bookmark.create({
      data: {
        userId: user.id,
        bookId,
        position: body.position,
        label: body.label || null,
        syncVersion,
      },
      select: bookmarkSelect,
    });
    await recordEvent(
      {
        userId: user.id,
        bookId,
        deviceId: req.deviceId,
        type: "bookmark.created",
        payload: { bookmarkId: row.id },
        idempotencyKey: idempotencyKeyOf(req),
      },
      tx,
    );
    return row;
  });

  res.status(201).json({ bookmark });
});

bookAnnotationsRouter.get("/notes", async (req, res) => {
  const user = currentUser(req);
  const bookId = await ownedBookId(user.id, param(req, "bookId"));
  const notes = await prisma.note.findMany({
    where: { userId: user.id, bookId, deletedAt: null },
    orderBy: { createdAt: "desc" },
    select: noteSelect,
  });
  res.json({ notes });
});

bookAnnotationsRouter.post("/notes", mutationLimiter, withIdempotency, async (req, res) => {
  const user = currentUser(req);
  const bookId = await ownedBookId(user.id, param(req, "bookId"));
  const body = z
    .object({
      body: z.string().trim().min(1).max(5000),
      highlightId: z.uuid().optional().nullable(),
      position: positionSchema.optional().nullable(),
    })
    .refine((v) => v.highlightId || v.position, {
      message: "A note needs a highlight or a reading position.",
    })
    .parse(req.body);

  if (body.highlightId) {
    const hl = await prisma.highlight.findFirst({
      where: { id: body.highlightId, userId: user.id, bookId, deletedAt: null },
      select: { id: true },
    });
    if (!hl) {throw new AppError(404, "HIGHLIGHT_NOT_FOUND", "That highlight isn't in this book.");}
  }

  const note = await prisma.$transaction(async (tx) => {
    // Also locks the user row, so the count below can't be raced
    const syncVersion = await nextSyncVersion(tx, user.id);
    if ((await tx.note.count({ where: { userId: user.id, bookId, deletedAt: null } })) >= MAX_NOTES_PER_BOOK) {
      throw limitReached("This book has too many notes. Delete some old ones first.");
    }
    const row = await tx.note.create({
      data: {
        userId: user.id,
        bookId,
        body: body.body,
        highlightId: body.highlightId ?? null,
        syncVersion,
        ...(body.position ? { position: body.position } : {}),
      },
      select: noteSelect,
    });
    await recordEvent(
      {
        userId: user.id,
        bookId,
        deviceId: req.deviceId,
        type: "note.created",
        payload: { noteId: row.id, highlightId: row.highlightId },
        idempotencyKey: idempotencyKeyOf(req),
      },
      tx,
    );
    return row;
  });

  res.status(201).json({ note });
});

// ---------- Item routes /highlights/:id, /bookmarks/:id, /notes/:id ----------

annotationsRouter.patch("/highlights/:id", mutationLimiter, withIdempotency, async (req, res) => {
  const user = currentUser(req);
  const id = uuidParam(req.params.id, "HIGHLIGHT_NOT_FOUND", "That highlight wasn't found.");
  const body = z.object({ color: highlightColor }).parse(req.body);

  const existing = await prisma.highlight.findFirst({
    where: { id, userId: user.id, deletedAt: null },
    select: { id: true, bookId: true },
  });
  if (!existing) {throw new AppError(404, "HIGHLIGHT_NOT_FOUND", "That highlight wasn't found.");}

  const highlight = await prisma.$transaction(async (tx) => {
    const syncVersion = await nextSyncVersion(tx, user.id);
    const row = await tx.highlight.update({
      where: { id },
      data: { color: body.color, syncVersion },
      select: highlightSelect,
    });
    await recordEvent(
      {
        userId: user.id,
        bookId: existing.bookId,
        deviceId: req.deviceId,
        type: "highlight.updated",
        payload: { highlightId: row.id, color: row.color },
        idempotencyKey: idempotencyKeyOf(req),
      },
      tx,
    );
    return row;
  });

  res.json({ highlight });
});

annotationsRouter.delete("/highlights/:id", mutationLimiter, withIdempotency, async (req, res) => {
  const user = currentUser(req);
  const id = uuidParam(req.params.id, "HIGHLIGHT_NOT_FOUND", "That highlight wasn't found.");
  const existing = await prisma.highlight.findFirst({
    where: { id, userId: user.id, deletedAt: null },
    select: { id: true, bookId: true },
  });
  if (!existing) {throw new AppError(404, "HIGHLIGHT_NOT_FOUND", "That highlight wasn't found.");}

  await prisma.$transaction(async (tx) => {
    const syncVersion = await nextSyncVersion(tx, user.id);
    await eraseSavedAnswers(tx, user.id, "highlight", id);
    // Other devices only need to know it's gone; the text itself is erased now
    await tx.highlight.update({
      where: { id },
      data: { deletedAt: new Date(), syncVersion, textSnapshot: "" },
    });
    await recordEvent(
      {
        userId: user.id,
        bookId: existing.bookId,
        deviceId: req.deviceId,
        type: "highlight.deleted",
        payload: { highlightId: id },
        idempotencyKey: idempotencyKeyOf(req),
      },
      tx,
    );
  });

  res.json({ deleted: true });
});

annotationsRouter.patch("/bookmarks/:id", mutationLimiter, withIdempotency, async (req, res) => {
  const user = currentUser(req);
  const id = uuidParam(req.params.id, "BOOKMARK_NOT_FOUND", "That bookmark wasn't found.");
  const body = z
    .object({ label: z.string().trim().max(BOOKMARK_LABEL_MAX).nullable() })
    .parse(req.body);

  const existing = await prisma.bookmark.findFirst({
    where: { id, userId: user.id, deletedAt: null },
    select: { id: true, bookId: true },
  });
  if (!existing) {throw new AppError(404, "BOOKMARK_NOT_FOUND", "That bookmark wasn't found.");}

  const bookmark = await prisma.$transaction(async (tx) => {
    const syncVersion = await nextSyncVersion(tx, user.id);
    const row = await tx.bookmark.update({
      where: { id },
      data: { label: body.label, syncVersion },
      select: bookmarkSelect,
    });
    await recordEvent(
      {
        userId: user.id,
        bookId: existing.bookId,
        deviceId: req.deviceId,
        type: "bookmark.updated",
        payload: { bookmarkId: row.id },
        idempotencyKey: idempotencyKeyOf(req),
      },
      tx,
    );
    return row;
  });

  res.json({ bookmark });
});

annotationsRouter.delete("/bookmarks/:id", mutationLimiter, withIdempotency, async (req, res) => {
  const user = currentUser(req);
  const id = uuidParam(req.params.id, "BOOKMARK_NOT_FOUND", "That bookmark wasn't found.");
  const existing = await prisma.bookmark.findFirst({
    where: { id, userId: user.id, deletedAt: null },
    select: { id: true, bookId: true },
  });
  if (!existing) {throw new AppError(404, "BOOKMARK_NOT_FOUND", "That bookmark wasn't found.");}

  await prisma.$transaction(async (tx) => {
    const syncVersion = await nextSyncVersion(tx, user.id);
    await eraseSavedAnswers(tx, user.id, "bookmark", id);
    // Other devices only need to know it's gone; the text itself is erased now
    await tx.bookmark.update({
      where: { id },
      data: { deletedAt: new Date(), syncVersion, label: null },
    });
    await recordEvent(
      {
        userId: user.id,
        bookId: existing.bookId,
        deviceId: req.deviceId,
        type: "bookmark.deleted",
        payload: { bookmarkId: id },
        idempotencyKey: idempotencyKeyOf(req),
      },
      tx,
    );
  });

  res.json({ deleted: true });
});

annotationsRouter.patch("/notes/:id", mutationLimiter, withIdempotency, async (req, res) => {
  const user = currentUser(req);
  const id = uuidParam(req.params.id, "NOTE_NOT_FOUND", "That note wasn't found.");
  const body = z.object({ body: z.string().trim().min(1).max(5000) }).parse(req.body);

  const existing = await prisma.note.findFirst({
    where: { id, userId: user.id, deletedAt: null },
    select: { id: true, bookId: true },
  });
  if (!existing) {throw new AppError(404, "NOTE_NOT_FOUND", "That note wasn't found.");}

  const note = await prisma.$transaction(async (tx) => {
    const syncVersion = await nextSyncVersion(tx, user.id);
    const row = await tx.note.update({
      where: { id },
      data: { body: body.body, syncVersion },
      select: noteSelect,
    });
    await recordEvent(
      {
        userId: user.id,
        bookId: existing.bookId,
        deviceId: req.deviceId,
        type: "note.updated",
        payload: { noteId: row.id },
        idempotencyKey: idempotencyKeyOf(req),
      },
      tx,
    );
    return row;
  });

  res.json({ note });
});

annotationsRouter.delete("/notes/:id", mutationLimiter, withIdempotency, async (req, res) => {
  const user = currentUser(req);
  const id = uuidParam(req.params.id, "NOTE_NOT_FOUND", "That note wasn't found.");
  const existing = await prisma.note.findFirst({
    where: { id, userId: user.id, deletedAt: null },
    select: { id: true, bookId: true },
  });
  if (!existing) {throw new AppError(404, "NOTE_NOT_FOUND", "That note wasn't found.");}

  await prisma.$transaction(async (tx) => {
    const syncVersion = await nextSyncVersion(tx, user.id);
    await eraseSavedAnswers(tx, user.id, "note", id);
    // Other devices only need to know it's gone; the text itself is erased now
    await tx.note.update({
      where: { id },
      data: { deletedAt: new Date(), syncVersion, body: "", position: Prisma.DbNull },
    });
    await recordEvent(
      {
        userId: user.id,
        bookId: existing.bookId,
        deviceId: req.deviceId,
        type: "note.deleted",
        payload: { noteId: id },
        idempotencyKey: idempotencyKeyOf(req),
      },
      tx,
    );
  });

  res.json({ deleted: true });
});

/** Saved answers for retries hold a copy of the text (up to 7 days): keep only the id there. */
async function eraseSavedAnswers(
  tx: Prisma.TransactionClient,
  userId: string,
  kind: "highlight" | "bookmark" | "note",
  id: string,
): Promise<void> {
  await tx.idempotencyRecord.updateMany({
    where: { userId, responseBody: { path: [kind, "id"], equals: id } },
    data: { responseBody: { [kind]: { id }, deleted: true } },
  });
}

function param(req: { params: Record<string, unknown> }, name: string): string | undefined {
  const value = req.params[name];
  return typeof value === "string" ? value : undefined;
}

async function ownedBookId(userId: string, raw: string | Array<string> | undefined): Promise<string> {
  if (typeof raw !== "string" || !z.uuid().safeParse(raw).success) {
    throw new AppError(404, "BOOK_NOT_FOUND", "This book isn't in your library.");
  }
  const book = await prisma.book.findFirst({ where: { id: raw, userId }, select: { id: true } });
  if (!book) {throw new AppError(404, "BOOK_NOT_FOUND", "This book isn't in your library.");}
  return book.id;
}

function uuidParam(value: string | Array<string> | undefined, code: string, message: string): string {
  if (typeof value !== "string" || !z.uuid().safeParse(value).success) {
    throw new AppError(404, code, message);
  }
  return value;
}
