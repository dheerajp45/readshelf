import { describe, expect, it } from "vitest";
import {
  buildWeekDays,
  selectContinueReading,
  selectStartReading,
} from "../src/components/home/home-reading";
import type { Book } from "../src/lib/api";

function book(id: string, overrides: Partial<Book> = {}): Book {
  return {
    id,
    title: `Book ${id}`,
    author: null,
    format: "epub",
    byteSize: 1,
    totalPages: null,
    totalChars: 1000,
    percentComplete: 0,
    currentPosition: null,
    progressUpdatedAt: null,
    hasCover: false,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

describe("selectContinueReading", () => {
  const books = [
    book("older", { percentComplete: 40, progressUpdatedAt: "2026-12-20T10:00:00Z" }),
    book("finished", { percentComplete: 100, progressUpdatedAt: "2026-12-23T10:00:00Z" }),
    book("never", { percentComplete: 0, progressUpdatedAt: null }),
    book("newest", { percentComplete: 5, progressUpdatedAt: "2026-12-22T09:00:00Z" }),
    book("opened-at-start", { percentComplete: 0, progressUpdatedAt: "2026-12-21T09:00:00Z" }),
  ];

  it("orders by last read, newest first, excluding finished and never-opened books", () => {
    expect(selectContinueReading(books).map((b) => b.id)).toEqual([
      "newest",
      "opened-at-start",
      "older",
    ]);
  });

  it("respects the limit", () => {
    expect(selectContinueReading(books, 2).map((b) => b.id)).toEqual(["newest", "opened-at-start"]);
  });

  it("treats over-100 percentages as finished", () => {
    const list = [book("over", { percentComplete: 140, progressUpdatedAt: "2026-12-22T09:00:00Z" })];
    expect(selectContinueReading(list)).toEqual([]);
  });

  it("does not mutate the input order", () => {
    const ids = books.map((b) => b.id);
    selectContinueReading(books);
    expect(books.map((b) => b.id)).toEqual(ids);
  });
});

describe("selectStartReading", () => {
  it("lists only never-opened books, newest upload first", () => {
    const list = [
      book("a", { createdAt: "2026-12-01T00:00:00Z" }),
      book("b", { createdAt: "2026-12-05T00:00:00Z" }),
      book("read", { percentComplete: 30, progressUpdatedAt: "2026-12-10T00:00:00Z" }),
      book("done", { percentComplete: 100, progressUpdatedAt: "2026-12-10T00:00:00Z" }),
    ];
    expect(selectStartReading(list).map((b) => b.id)).toEqual(["b", "a"]);
  });
});

describe("buildWeekDays", () => {
  it("builds Monday–Sunday from the account week and marks today and future days", () => {
    const days = buildWeekDays({
      today: { date: "2026-12-23", seconds: 600 },
      week: { startDate: "2026-12-21", endDate: "2026-12-27", seconds: 2400 },
      heatmap: {
        from: "2025-12-24",
        to: "2026-12-23",
        days: [
          { date: "2026-12-20", seconds: 9999 },
          { date: "2026-12-21", seconds: 1800 },
          { date: "2026-12-22", seconds: 0 },
          { date: "2026-12-23", seconds: 600 },
        ],
      },
    });
    expect(days.map((d) => d.label)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    expect(days.map((d) => d.date)).toEqual([
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
      "2026-12-24",
      "2026-12-25",
      "2026-12-26",
      "2026-12-27",
    ]);
    expect(days.map((d) => d.seconds)).toEqual([1800, 0, 600, 0, 0, 0, 0]);
    expect(days.filter((d) => d.isToday).map((d) => d.date)).toEqual(["2026-12-23"]);
    expect(days.filter((d) => d.isFuture).map((d) => d.date)).toEqual([
      "2026-12-24",
      "2026-12-25",
      "2026-12-26",
      "2026-12-27",
    ]);
  });

  it("crosses month and year boundaries", () => {
    const days = buildWeekDays({
      today: { date: "2027-01-01", seconds: 0 },
      week: { startDate: "2026-12-28", endDate: "2027-01-03", seconds: 0 },
      heatmap: { from: "2026-01-02", to: "2027-01-01", days: [] },
    });
    expect(days.at(-1)?.date).toBe("2027-01-03");
    expect(days[4]?.isToday).toBe(true);
  });
});
