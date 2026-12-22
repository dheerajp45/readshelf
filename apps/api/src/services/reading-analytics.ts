/**
 * Private book-progress analytics (D110).
 * Saved PDF progress comes from furthestPosition.page. EPUB stays a percentage.
 * Completed books use the library rule: stored percentComplete >= 100.
 */

import { z } from "zod";

const pdfPositionSchema = z.object({ page: z.number().int().nonnegative() });
const epubPositionSchema = z.object({
  spineIndex: z.number().int().nonnegative(),
  charOffset: z.number().int().nonnegative(),
});

export type AnalyticsBookInput = {
  id: string;
  title: string;
  author: string | null;
  format: "pdf" | "epub";
  totalPages: number | null;
  totalChars: number | null;
  progress: {
    userId: string;
    furthestPosition: unknown;
    percentComplete: number;
  } | null;
};

export type AnalyticsBook = {
  bookId: string;
  title: string;
  author: string | null;
  format: "pdf" | "epub";
  percentComplete: number | null;
  completed: boolean;
  pdfProgress: {
    savedPage: number;
    totalPages: number;
  } | null;
};

export type ActivityBooksResponse = {
  completedBookCount: number;
  pdfProgress: {
    savedPages: number;
    totalPages: number;
    bookCount: number;
  };
  books: Array<AnalyticsBook>;
};

function validPdfTotal(totalPages: number | null): totalPages is number {
  return typeof totalPages === "number" && Number.isInteger(totalPages) && totalPages >= 1;
}

function validEpubTotal(totalChars: number | null): boolean {
  return typeof totalChars === "number" && Number.isInteger(totalChars) && totalChars >= 1;
}

function boundedPercent(value: number): number | null {
  if (!Number.isFinite(value)) {
    return null;
  }
  return Math.min(100, Math.max(0, value));
}

function compareText(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

export function buildActivityBooks(
  ownerId: string,
  rows: Array<AnalyticsBookInput>,
): ActivityBooksResponse {
  let completedBookCount = 0;
  let savedPages = 0;
  let totalPages = 0;
  let bookCount = 0;
  const books: Array<AnalyticsBook> = [];

  for (const row of rows) {
    // Related progress must belong to the same owner.
    const progress = row.progress && row.progress.userId === ownerId ? row.progress : null;
    const storedPercent = progress ? boundedPercent(progress.percentComplete) : 0;
    const completed = (progress?.percentComplete ?? 0) >= 100;
    if (completed) {
      completedBookCount += 1;
    }

    let percentComplete = progress ? storedPercent : 0;
    let pdfProgress: AnalyticsBook["pdfProgress"] = null;

    if (row.format === "pdf") {
      if (validPdfTotal(row.totalPages)) {
        let page = 0;
        let positionValid = true;
        if (progress) {
          const parsed = pdfPositionSchema.safeParse(progress.furthestPosition);
          if (parsed.success) {
            page = Math.min(parsed.data.page, row.totalPages);
          } else {
            positionValid = false;
          }
        }
        if (positionValid) {
          pdfProgress = { savedPage: page, totalPages: row.totalPages };
          savedPages += page;
          totalPages += row.totalPages;
          bookCount += 1;
        } else {
          percentComplete = null;
        }
      } else {
        percentComplete = null;
      }
    } else if (!validEpubTotal(row.totalChars)) {
      percentComplete = null;
    } else if (progress) {
      const parsed = epubPositionSchema.safeParse(progress.furthestPosition);
      if (!parsed.success || storedPercent === null) {
        percentComplete = null;
      }
    }

    books.push({
      bookId: row.id,
      title: row.title,
      author: row.author,
      format: row.format,
      percentComplete,
      completed,
      pdfProgress,
    });
  }

  books.sort((a, b) => {
    if (a.completed !== b.completed) {
      return a.completed ? -1 : 1;
    }
    return compareText(a.title, b.title) || compareText(a.bookId, b.bookId);
  });

  return {
    completedBookCount,
    pdfProgress: { savedPages, totalPages, bookCount },
    books,
  };
}
