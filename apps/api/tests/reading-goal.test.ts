import { describe, expect, it } from "vitest";
import { finishAfterCorrection } from "../src/services/book-finish.js";
import {
  aggregateByCalendarDay,
  attributeOverlappingIntervals,
} from "../src/services/reading-activity.js";
import {
  goalProgress,
  secondsInYear,
  yearOf,
  zonedYearBounds,
} from "../src/services/reading-goal.js";
import { calendarDateInZone } from "../src/services/timezone.js";

const books = (target: number, amount: number, today: string) =>
  goalProgress({ kind: "books", target, amount, today });
const hours = (target: number, amountHours: number, today: string) =>
  goalProgress({ kind: "hours", target, amount: amountHours * 3600, today });

describe("goalProgress", () => {
  it("starts the pace on the day the goal was set (owner, 2026-12-27)", () => {
    const july = (amount: number, today: string, startDay?: string) =>
      goalProgress({ kind: "books", target: 12, amount, today, startDay });
    // Set on 1 July: on track that day, even with nothing read
    expect(july(0, "2027-07-01", "2027-07-01")).toMatchObject({ status: "on_track", behind: 0 });
    // Without the set day the old whole-year pace would already say 5 behind
    expect(july(0, "2027-07-01")).toMatchObject({ status: "behind", behind: 5 });
    // 184 days from 1 July to New Year: 12 books due evenly, so 6 by 1 October (92 days)...
    expect(july(6, "2027-10-01", "2027-07-01")).toMatchObject({ status: "on_track" });
    expect(july(4, "2027-10-01", "2027-07-01")).toMatchObject({ status: "behind", behind: 2 });
    // ...and books read before the goal count as a head start
    expect(july(3, "2027-07-15", "2027-07-01")).toMatchObject({ status: "on_track" });
    // A set day from last year (a goal kept over New Year can't happen, but be safe) means 1 January
    expect(july(0, "2027-07-01", "2026-12-30")).toMatchObject({ status: "behind", behind: 5 });
  });

  it("never starts the year behind", () => {
    expect(books(1000, 0, "2027-01-01")).toEqual({ done: 0, status: "on_track", behind: 0 });
    expect(hours(8760, 0, "2027-01-01")).toEqual({ done: 0, status: "on_track", behind: 0 });
  });

  it("counts only whole books behind, from the days that have passed", () => {
    // 24 a year: the 11th book is due after 167.3 days, so on day 169 (18 June)
    expect(books(24, 9, "2027-06-17")).toMatchObject({ status: "behind", behind: 1 });
    expect(books(24, 9, "2027-06-18")).toMatchObject({ status: "behind", behind: 2 });
    expect(books(24, 11, "2027-06-18")).toMatchObject({ status: "on_track", behind: 0 });
    expect(books(24, 20, "2027-06-18")).toMatchObject({ status: "on_track", behind: 0 });
  });

  it("is exact when the pace lands on a whole number", () => {
    // One a day: 73 days have passed on 15 March
    expect(books(365, 73, "2027-03-15")).toMatchObject({ status: "on_track" });
    expect(books(365, 72, "2027-03-15")).toMatchObject({ status: "behind", behind: 1 });
  });

  it("knows leap years", () => {
    // 2028 has 366 days: 31 December is day 366, so 365 have passed
    expect(books(366, 365, "2028-12-31")).toMatchObject({ status: "on_track" });
    expect(books(366, 364, "2028-12-31")).toMatchObject({ status: "behind", behind: 1 });
    expect(books(365, 364, "2027-12-31")).toMatchObject({ status: "on_track" });
  });

  it("says reached at the target and keeps counting past it", () => {
    expect(books(24, 24, "2027-02-01")).toEqual({ done: 24, status: "reached", behind: 0 });
    expect(books(24, 26, "2027-12-31")).toEqual({ done: 26, status: "reached", behind: 0 });
  });

  it("rounds hours down, so the last minutes still count as missing", () => {
    expect(hours(10, 0.55, "2027-01-01").done).toBe(0.5);
    expect(hours(10, 9.99, "2027-01-02")).toEqual({ done: 9.9, status: "on_track", behind: 0 });
    expect(hours(10, 10, "2027-01-02")).toEqual({ done: 10, status: "reached", behind: 0 });
  });

  it("ignores less than an hour behind", () => {
    // 365 hours a year: 10 hours are due after 10 days
    expect(hours(365, 9.1, "2027-01-11")).toMatchObject({ status: "on_track" });
    expect(hours(365, 9, "2027-01-11")).toMatchObject({ status: "behind", behind: 1 });
  });
});

describe("the reader's year", () => {
  it("starts and ends at local midnight", () => {
    expect(zonedYearBounds(2027, "Asia/Kolkata")).toEqual({
      start: new Date("2026-12-31T18:30:00.000Z"),
      end: new Date("2027-12-31T18:30:00.000Z"),
    });
    expect(zonedYearBounds(2027, "America/Los_Angeles")).toEqual({
      start: new Date("2027-01-01T08:00:00.000Z"),
      end: new Date("2028-01-01T08:00:00.000Z"),
    });
  });

  it("can be a different year for two readers at the same moment", () => {
    const now = new Date("2026-12-31T20:00:00Z");
    expect(yearOf(calendarDateInZone(now, "Asia/Kolkata"))).toBe(2027);
    expect(yearOf(calendarDateInZone(now, "UTC"))).toBe(2026);
  });

  it("splits a session across New Year's midnight and keeps each paper log in its own year", () => {
    const slices = attributeOverlappingIntervals([
      {
        id: "s1",
        bookId: "b1",
        startedAt: new Date("2026-12-31T18:00:00Z"), // 23:30 in Kolkata
        creditedUntil: new Date("2026-12-31T19:15:00Z"), // 00:45 in Kolkata
      },
    ]);
    const days = aggregateByCalendarDay(
      slices,
      [
        { bookId: "b1", loggedAt: new Date("2026-12-31T06:30:00Z"), minutes: 20 },
        { bookId: "b1", loggedAt: new Date("2027-01-01T06:30:00Z"), minutes: 10 },
      ],
      "Asia/Kolkata",
    );
    expect(secondsInYear(days, 2026)).toBe((30 + 20) * 60);
    expect(secondsInYear(days, 2027)).toBe((45 + 10) * 60);
  });
});

describe("finishAfterCorrection", () => {
  const logDay = new Date("2026-12-30T06:30:00Z");
  const newDay = new Date("2027-01-02T06:30:00Z");
  const finishingLog = { loggedAt: logDay, percentComplete: 100 };

  it("drops a finish when the log that made it was wrong", () => {
    const base = { finishedAt: logDay, furthestPercent: 40, before: finishingLog };
    expect(finishAfterCorrection({ ...base, after: null })).toBeNull();
    expect(
      finishAfterCorrection({ ...base, after: { loggedAt: logDay, percentComplete: 40 } }),
    ).toBeNull();
  });

  it("moves the finish with the log's date", () => {
    expect(
      finishAfterCorrection({
        finishedAt: logDay,
        furthestPercent: 100,
        before: finishingLog,
        after: { loggedAt: newDay, percentComplete: 100 },
      }),
    ).toEqual(newDay);
  });

  it("keeps the finish when the reader only moved back, then fixed the log's note", () => {
    expect(
      finishAfterCorrection({
        finishedAt: logDay,
        furthestPercent: 10,
        before: finishingLog,
        after: finishingLog,
      }),
    ).toEqual(logDay);
  });

  it("leaves a finish from anywhere else alone, even from another log on the same day", () => {
    const other = new Date("2026-06-01T10:00:00Z");
    expect(
      finishAfterCorrection({ finishedAt: other, furthestPercent: 40, before: finishingLog, after: null }),
    ).toEqual(other);
    expect(
      finishAfterCorrection({
        finishedAt: logDay,
        furthestPercent: 100,
        before: { loggedAt: logDay, percentComplete: 25 },
        after: { loggedAt: newDay, percentComplete: 25 },
      }),
    ).toEqual(logDay);
  });

  it("sets it when a corrected log now reaches the end", () => {
    expect(
      finishAfterCorrection({
        finishedAt: null,
        furthestPercent: 100,
        before: { loggedAt: logDay, percentComplete: 90 },
        after: finishingLog,
      }),
    ).toEqual(logDay);
  });
});
