import { describe, expect, it } from "vitest";
import { AppError } from "../src/errors.js";
import {
  offlineLogPosition,
  planOfflineLogProgress,
  resolveOfflineLoggedAt,
  undoOfflineLog,
  NO_PREVIOUS_PLACE,
} from "../src/services/offline-log.js";
import type { OfflineLogBook } from "../src/services/offline-log.js";
import { aggregateByCalendarDay } from "../src/services/reading-activity.js";
import { calendarDateInZone } from "../src/services/timezone.js";

const pdf: OfflineLogBook = { format: "pdf", totalPages: 200, totalChars: null, spineCharCounts: [] };
const epub: OfflineLogBook = {
  format: "epub",
  totalPages: null,
  totalChars: 1000,
  spineCharCounts: [100, 400, 500],
};

describe("offline log position (D021, D084)", () => {
  it("uses the PDF page and rejects pages past the end", () => {
    expect(offlineLogPosition(pdf, { page: 45 })).toEqual({ page: 45 });
    expect(() => offlineLogPosition(pdf, { page: 201 })).toThrow(AppError);
    expect(() => offlineLogPosition(pdf, { percent: 10 })).toThrow(/page number/);
  });

  it("converts EPUB overall % to spineIndex + charOffset on the server", () => {
    // 30% of 1000 chars = 300 → 100 in spine 0, then 200 into spine 1
    expect(offlineLogPosition(epub, { percent: 30 })).toEqual({ spineIndex: 1, charOffset: 200 });
    // Exact chapter boundary snaps to the next spine start
    expect(offlineLogPosition(epub, { percent: 10 })).toEqual({ spineIndex: 1, charOffset: 0 });
    expect(offlineLogPosition(epub, { percent: 100 })).toEqual({ spineIndex: 2, charOffset: 500 });
    expect(() => offlineLogPosition(epub, { page: 3 })).toThrow(/overall percent/);
  });
});

describe("offline log progress (D091)", () => {
  it("moves current forward and raises furthest when the log is ahead", () => {
    const plan = planOfflineLogProgress({
      book: pdf,
      logged: { page: 120 },
      existingCurrent: { page: 90 },
      existingFurthest: { page: 100 },
      moveCurrentBack: false,
    });
    expect(plan).toMatchObject({
      behind: false,
      moveCurrent: true,
      current: { page: 120 },
      furthest: { page: 120 },
      percentComplete: 60,
    });
  });

  it("keeps current when behind and the box is unticked", () => {
    const plan = planOfflineLogProgress({
      book: pdf,
      logged: { page: 45 },
      existingCurrent: { page: 90 },
      existingFurthest: { page: 100 },
      moveCurrentBack: false,
    });
    expect(plan).toMatchObject({
      behind: true,
      moveCurrent: false,
      current: { page: 90 },
      furthest: { page: 100 },
      percentComplete: 50,
    });
  });

  it("moves current back only when ticked; furthest stays max-only", () => {
    const plan = planOfflineLogProgress({
      book: pdf,
      logged: { page: 45 },
      existingCurrent: { page: 90 },
      existingFurthest: { page: 100 },
      moveCurrentBack: true,
    });
    expect(plan).toMatchObject({
      behind: true,
      moveCurrent: true,
      current: { page: 45 },
      furthest: { page: 100 },
      percentComplete: 50,
    });
  });

  it("seeds both positions on a first-ever log", () => {
    const plan = planOfflineLogProgress({
      book: epub,
      logged: offlineLogPosition(epub, { percent: 30 }),
      existingCurrent: null,
      existingFurthest: null,
      moveCurrentBack: false,
    });
    expect(plan).toMatchObject({
      behind: false,
      moveCurrent: true,
      current: { spineIndex: 1, charOffset: 200 },
      percentComplete: 30,
    });
  });

  it("compares EPUB logs against the current place even when it has a cfi", () => {
    const plan = planOfflineLogProgress({
      book: epub,
      logged: offlineLogPosition(epub, { percent: 20 }),
      existingCurrent: { spineIndex: 2, charOffset: 50, cfi: "epubcfi(/6/6!/4/2)" },
      existingFurthest: { spineIndex: 2, charOffset: 50, cfi: "epubcfi(/6/6!/4/2)" },
      moveCurrentBack: false,
    });
    expect(plan.behind).toBe(true);
    expect(plan.current).toEqual({ spineIndex: 2, charOffset: 50, cfi: "epubcfi(/6/6!/4/2)" });
    expect(plan.percentComplete).toBe(55);
  });
});

describe("offline log date → activity day (D109)", () => {
  const now = new Date("2026-12-24T02:30:00Z"); // 08:00 on Dec 24 in Kolkata, still Dec 23 in New York

  it("defaults to now when no date is sent", () => {
    expect(resolveOfflineLoggedAt({ timeZone: "Asia/Kolkata", now })).toEqual(now);
  });

  it("uses now for today in the account timezone (not UTC)", () => {
    expect(resolveOfflineLoggedAt({ date: "2026-12-24", timeZone: "Asia/Kolkata", now })).toEqual(now);
    expect(resolveOfflineLoggedAt({ date: "2026-12-23", timeZone: "America/New_York", now })).toEqual(now);
  });

  it("puts a past day at local noon so it lands on that calendar day", () => {
    for (const timeZone of ["Asia/Kolkata", "America/New_York", "Pacific/Kiritimati", "Pacific/Pago_Pago", "UTC"]) {
      const at = resolveOfflineLoggedAt({ date: "2026-12-20", timeZone, now });
      expect(calendarDateInZone(at, timeZone)).toBe("2026-12-20");
    }
  });

  it("stays inside a DST-change day", () => {
    const at = resolveOfflineLoggedAt({ date: "2026-03-08", timeZone: "America/New_York", now });
    expect(calendarDateInZone(at, "America/New_York")).toBe("2026-03-08");
  });

  it("rejects future and impossible dates", () => {
    // Dec 24 is already today in Kolkata but still the future in New York
    expect(() => resolveOfflineLoggedAt({ date: "2026-12-24", timeZone: "America/New_York", now })).toThrow(
      /future/,
    );
    expect(() => resolveOfflineLoggedAt({ date: "2026-02-31", timeZone: "UTC", now })).toThrow(AppError);
    expect(() =>
      resolveOfflineLoggedAt({ loggedAt: "2027-01-05T00:00:00Z", timeZone: "UTC", now }),
    ).toThrow(/future/);
  });

  it("counts the logged minutes as paper time on that day in the heatmap aggregation", () => {
    const timeZone = "Asia/Kolkata";
    const loggedAt = resolveOfflineLoggedAt({ date: "2026-12-20", timeZone, now });
    const days = aggregateByCalendarDay([], [{ bookId: "b1", loggedAt, minutes: 25 }], timeZone);
    const day = days.get("2026-12-20");
    expect(day?.paperSeconds).toBe(25 * 60);
    expect(day?.browserSeconds).toBe(0);
    expect(day?.byBook.get("b1")?.paperSeconds).toBe(25 * 60);
    expect(days.has("2026-12-24")).toBe(false);
  });
});

describe("paper page numbers (D114)", () => {
  it("maps a paper page to the same share of the file", () => {
    expect(offlineLogPosition(pdf, { paperPage: 150, paperPages: 300 })).toEqual({ page: 100 });
    expect(offlineLogPosition(pdf, { paperPage: 1, paperPages: 900 })).toEqual({ page: 1 });
    expect(offlineLogPosition(epub, { paperPage: 90, paperPages: 300 })).toEqual({
      spineIndex: 1,
      charOffset: 200,
    });
  });

  it("needs a page count and rejects pages past the end", () => {
    expect(() => offlineLogPosition(epub, { paperPage: 5 })).toThrow(/how many pages/);
    expect(() => offlineLogPosition(epub, { paperPage: 301, paperPages: 300 })).toThrow(/between 1 and 300/);
    expect(() =>
      offlineLogPosition({ ...pdf, totalPages: null }, { paperPage: 5, paperPages: 300 }),
    ).toThrow(/no page count/);
  });
});

describe("undoing a log (D114)", () => {
  const base = { book: pdf, logged: { page: 180 }, current: { page: 180 }, furthest: { page: 180 } };

  it("restores the place and percent from before a wrong log", () => {
    expect(
      undoOfflineLog({ ...base, previousCurrent: { page: 40 }, previousFurthest: { page: 60 } }),
    ).toEqual({ kind: "restore", current: { page: 40 }, furthest: { page: 60 }, percentComplete: 30 });
  });

  it("clears progress when the log was the first", () => {
    expect(
      undoOfflineLog({
        ...base,
        previousCurrent: NO_PREVIOUS_PLACE,
        previousFurthest: NO_PREVIOUS_PLACE,
      }),
    ).toEqual({ kind: "clear" });
  });

  it("never touches a place reached since, or logs from before undo existed", () => {
    const previous = { previousCurrent: { page: 40 }, previousFurthest: { page: 60 } };
    expect(
      undoOfflineLog({ ...base, ...previous, current: { page: 190 }, furthest: { page: 190 } }),
    ).toEqual({ kind: "unchanged" });
    expect(undoOfflineLog({ ...base, previousCurrent: null, previousFurthest: null })).toEqual({
      kind: "unchanged",
    });
  });

  it("keeps furthest at least as far as the reading place", () => {
    expect(
      undoOfflineLog({
        ...base,
        current: { page: 90 },
        previousCurrent: { page: 40 },
        previousFurthest: { page: 60 },
      }),
    ).toMatchObject({ current: { page: 90 }, furthest: { page: 90 }, percentComplete: 45 });
  });
});
