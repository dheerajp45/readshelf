import { Router } from "express";
import type { Response } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { exportLimiter } from "../middleware/rate-limit.js";
import { currentUser, requireSession } from "../middleware/session.js";
import { EXPORT_CONTENT_TYPE, exportFileName, formatExport } from "../services/export.js";
import type { ExportBook, ExportFormat } from "../services/export.js";
import { findOwnedBook, idParam } from "./books/shared.js";

/** Highlights and notes as a file: one book, or the whole library (D124). */
export const exportRouter = Router();

const exportQuery = z.object({
  format: z.enum(["md", "csv"], { error: "Choose md or csv." }),
});

const bookSelect = { id: true, title: true, author: true } as const;

exportRouter.get("/books/:bookId/export", requireSession, exportLimiter, async (req, res) => {
  const user = currentUser(req);
  const { format } = exportQuery.parse(req.query);
  const book = await findOwnedBook(user.id, idParam(req.params.bookId), bookSelect);
  const [entry] = await loadAnnotations(user.id, [book], book.id);
  sendFile(res, format, exportFileName(book.title, format), formatExport(format, [entry!], "book"));
});

exportRouter.get("/export", requireSession, exportLimiter, async (req, res) => {
  const user = currentUser(req);
  const { format } = exportQuery.parse(req.query);
  const books = await prisma.book.findMany({
    where: { userId: user.id },
    orderBy: [{ title: "asc" }, { createdAt: "asc" }],
    select: bookSelect,
  });
  const entries = await loadAnnotations(user.id, books);
  sendFile(res, format, exportFileName(null, format), formatExport(format, entries, "library"));
});

async function loadAnnotations(
  userId: string,
  books: Array<{ id: string; title: string; author: string | null }>,
  bookId?: string,
): Promise<Array<ExportBook>> {
  // Scoped by userId in every query; deleted rows never leave the database (D124)
  const where = { userId, deletedAt: null, ...(bookId ? { bookId } : {}) };
  const select = { id: true, bookId: true, position: true, createdAt: true } as const;
  const [highlights, notes, bookmarks] = await Promise.all([
    prisma.highlight.findMany({ where, select: { ...select, textSnapshot: true, color: true } }),
    prisma.note.findMany({ where, select: { ...select, body: true, highlightId: true } }),
    prisma.bookmark.findMany({ where, select: { ...select, label: true } }),
  ]);

  const entries = new Map(
    books.map((book) => [
      book.id,
      {
        title: book.title,
        author: book.author,
        highlights: [],
        notes: [],
        bookmarks: [],
      } as ExportBook,
    ]),
  );
  for (const row of highlights) {
    entries.get(row.bookId)?.highlights.push(row);
  }
  for (const row of notes) {
    entries.get(row.bookId)?.notes.push(row);
  }
  for (const row of bookmarks) {
    entries.get(row.bookId)?.bookmarks.push(row);
  }
  return [...entries.values()];
}

function sendFile(res: Response, format: ExportFormat, fileName: string, body: string): void {
  res.set({
    "Content-Type": EXPORT_CONTENT_TYPE[format],
    "Content-Disposition": `attachment; filename="${fileName}"`,
    "Cache-Control": "private, no-store",
  });
  res.send(body);
}
