import { describe, expect, it } from "vitest";
import { buildActivityBooks } from "../src/services/reading-analytics.js";
import type { AnalyticsBookInput } from "../src/services/reading-analytics.js";
import { isValidCalendarDate } from "../src/services/timezone.js";

const owner = "owner-1";

function book(overrides: Partial<AnalyticsBookInput> & Pick<AnalyticsBookInput, "id">): AnalyticsBookInput {
  return {
    title: overrides.id,
    author: null,
    format: "pdf",
    totalPages: 100,
    totalChars: null,
    progress: null,
    ...overrides,
  };
}

function progress(userId: string, furthestPosition: unknown, percentComplete: number) {
  return { userId, furthestPosition, percentComplete };
}

describe("buildActivityBooks", () => {
  it("returns empty totals when there are no books", () => {
    expect(buildActivityBooks(owner, [])).toEqual({
      completedBookCount: 0,
      pdfProgress: { savedPages: 0, totalPages: 0, bookCount: 0 },
      books: [],
    });
  });

  it("counts a PDF without progress as zero saved pages", () => {
    const result = buildActivityBooks(owner, [book({ id: "a", totalPages: 240 })]);
    expect(result.books[0]?.pdfProgress).toEqual({ savedPage: 0, totalPages: 240 });
    expect(result.pdfProgress).toEqual({ savedPages: 0, totalPages: 240, bookCount: 1 });
  });

  it("uses the saved furthest page and clamps it to the total", () => {
    const result = buildActivityBooks(owner, [
      book({ id: "a", totalPages: 100, progress: progress(owner, { page: 42 }, 42) }),
      book({ id: "b", totalPages: 50, progress: progress(owner, { page: 80 }, 100) }),
    ]);
    expect(result.pdfProgress).toEqual({ savedPages: 92, totalPages: 150, bookCount: 2 });
    expect(result.books.find((item) => item.bookId === "b")?.pdfProgress?.savedPage).toBe(50);
  });

  it("keeps EPUB progress as a bounded percentage without page counts", () => {
    const result = buildActivityBooks(owner, [
      book({
        id: "e",
        format: "epub",
        totalPages: null,
        totalChars: 10_000,
        progress: progress(owner, { spineIndex: 2, charOffset: 10 }, 140),
      }),
    ]);
    expect(result.books[0]).toMatchObject({
      format: "epub",
      percentComplete: 100,
      pdfProgress: null,
      completed: true,
    });
    expect(result.pdfProgress.bookCount).toBe(0);
  });

  it("marks missing or invalid totals unavailable and excludes them from PDF sums", () => {
    const result = buildActivityBooks(owner, [
      book({ id: "missing", totalPages: null }),
      book({ id: "zero", totalPages: 0 }),
      book({
        id: "epub",
        format: "epub",
        totalPages: null,
        totalChars: null,
        progress: progress(owner, { spineIndex: 0, charOffset: 0 }, 0),
      }),
      book({ id: "ok", totalPages: 10, progress: progress(owner, { page: 3 }, 30) }),
    ]);
    for (const id of ["missing", "zero", "epub"]) {
      expect(result.books.find((item) => item.bookId === id)?.percentComplete).toBeNull();
    }
    expect(result.pdfProgress).toEqual({ savedPages: 3, totalPages: 10, bookCount: 1 });
  });

  it("classifies completion with the library rule and lists completed books first", () => {
    const result = buildActivityBooks(owner, [
      book({ id: "b", title: "Beta", progress: progress(owner, { page: 99 }, 99.9) }),
      book({ id: "c", title: "Zulu", progress: progress(owner, { page: 100 }, 100) }),
      book({ id: "a", title: "Alpha", progress: progress(owner, { page: 100 }, 100) }),
      book({ id: "d", title: "Alpha", progress: progress(owner, { page: 100 }, 100) }),
    ]);
    expect(result.completedBookCount).toBe(3);
    expect(result.books.map((item) => item.bookId)).toEqual(["a", "d", "c", "b"]);
    expect(result.books.find((item) => item.bookId === "b")?.completed).toBe(false);
  });

  it("reduces saved PDF progress after a backward explicit Save", () => {
    const before = buildActivityBooks(owner, [
      book({ id: "a", progress: progress(owner, { page: 90 }, 90) }),
    ]);
    const after = buildActivityBooks(owner, [
      book({ id: "a", progress: progress(owner, { page: 20 }, 20) }),
    ]);
    expect(before.pdfProgress.savedPages).toBe(90);
    expect(after.pdfProgress.savedPages).toBe(20);
  });

  it("ignores progress that belongs to another owner", () => {
    const result = buildActivityBooks(owner, [
      book({ id: "a", progress: progress("someone-else", { page: 80 }, 100) }),
    ]);
    expect(result.completedBookCount).toBe(0);
    expect(result.books[0]?.pdfProgress?.savedPage).toBe(0);
  });

  it("returns only the documented response fields", () => {
    const result = buildActivityBooks(owner, [
      book({
        id: "a",
        progress: progress(owner, { page: 4 }, 4),
      }),
    ]);
    expect(Object.keys(result).sort()).toEqual(["books", "completedBookCount", "pdfProgress"]);
    expect(Object.keys(result.books[0]!).sort()).toEqual([
      "author",
      "bookId",
      "completed",
      "format",
      "pdfProgress",
      "percentComplete",
      "title",
    ]);
    expect(JSON.stringify(result)).not.toMatch(/storageKey|furthestPosition|userId/);
  });

  it("marks an invalid saved PDF position unavailable", () => {
    const result = buildActivityBooks(owner, [
      book({ id: "a", progress: progress(owner, { spineIndex: 1, charOffset: 2 }, 10) }),
    ]);
    expect(result.books[0]?.pdfProgress).toBeNull();
    expect(result.books[0]?.percentComplete).toBeNull();
    expect(result.pdfProgress.bookCount).toBe(0);
  });
});

describe("isValidCalendarDate", () => {
  it.each(["2026-01-15", "2024-02-29", "2000-02-29"])("accepts %s", (value) => {
    expect(isValidCalendarDate(value)).toBe(true);
  });

  it.each(["2026-02-31", "2026-02-29", "2026-13-01", "2026-00-10", "2026-04-31", "1900-02-29", "2026-1-15"])(
    "rejects %s",
    (value) => {
      expect(isValidCalendarDate(value)).toBe(false);
    },
  );
});
