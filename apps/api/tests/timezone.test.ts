import { describe, expect, it } from "vitest";
import {
  aggregateByCalendarDay,
  attributeOverlappingIntervals,
} from "../src/services/reading-activity.js";
import {
  addCalendarDays,
  calendarDateInZone,
  isValidCalendarDate,
  zonedDayBounds,
  zonedMidnightUtc,
} from "../src/services/timezone.js";

describe("calendar dates", () => {
  it("refuses years that made the old code loop for hours", () => {
    for (const date of ["0001-01-01", "0099-12-31", "1899-12-31", "2201-01-01", "9999-12-31"]) {
      expect(isValidCalendarDate(date)).toBe(false);
    }
    expect(isValidCalendarDate("1900-01-01")).toBe(true);
    expect(isValidCalendarDate("2026-02-29")).toBe(false);
  });

  it("finishes fast even for a year-1 date", () => {
    const started = performance.now();
    zonedMidnightUtc("0001-01-01", "Asia/Kolkata");
    expect(performance.now() - started).toBeLessThan(1000);
    expect(addCalendarDays("0001-01-01", 1)).toBe("0001-01-02");
  });

  it("finds the first second of a day in every kind of timezone", () => {
    const cases: Array<[string, string, string]> = [
      ["2026-01-15", "UTC", "2026-01-15T00:00:00.000Z"],
      ["2026-01-15", "Asia/Kolkata", "2026-01-14T18:30:00.000Z"],
      ["2026-03-08", "America/New_York", "2026-03-08T05:00:00.000Z"],
      ["2026-03-09", "America/New_York", "2026-03-09T04:00:00.000Z"],
      ["2026-11-01", "America/New_York", "2026-11-01T04:00:00.000Z"],
      ["2026-01-15", "Pacific/Kiritimati", "2026-01-14T10:00:00.000Z"],
      // Midnight doesn't exist here: clocks jump from 23:59 to 01:00
      ["2018-11-04", "America/Sao_Paulo", "2018-11-04T03:00:00.000Z"],
    ];
    for (const [date, zone, expected] of cases) {
      const start = zonedMidnightUtc(date, zone);
      expect(start.toISOString(), `${date} ${zone}`).toBe(expected);
      expect(calendarDateInZone(new Date(start.getTime() - 1000), zone) < date).toBe(true);
    }
  });

  it("gives an empty day for one Samoa skipped", () => {
    const { start, end } = zonedDayBounds("2011-12-30", "Pacific/Apia");
    expect(end.getTime()).toBe(start.getTime());
  });
});

it("adds up 5,000 sessions quickly", () => {
  const first = Date.UTC(2025, 0, 1);
  const sessions = Array.from({ length: 5000 }, (_, i) => ({
    id: String(i).padStart(5, "0"),
    bookId: "b",
    startedAt: new Date(first + i * 2 * 3_600_000),
    creditedUntil: new Date(first + i * 2 * 3_600_000 + 1_800_000),
  }));
  const started = performance.now();
  const days = aggregateByCalendarDay(attributeOverlappingIntervals(sessions), [], "America/New_York");
  const took = performance.now() - started;
  const total = [...days.values()].reduce((sum, day) => sum + day.totalSeconds, 0);
  expect(total).toBe(5000 * 1800);
  // 33.7 s before the fix; generous so a busy machine doesn't fail it
  expect(took).toBeLessThan(3000);
});
