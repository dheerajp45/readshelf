import { describe, expect, it } from "vitest";
import {
  aggregateByCalendarDay,
  attributeOverlappingIntervals,
  computeStreaks,
  sessionToInterval,
} from "../src/services/reading-activity.js";
import { calendarDateInZone, zonedMidnightUtc } from "../src/services/timezone.js";

describe("attributeOverlappingIntervals", () => {
  it("attributes overlap to the most recently started session", () => {
    const aStart = new Date("2026-01-01T10:00:00.000Z");
    const bStart = new Date("2026-01-01T10:05:00.000Z");
    const slices = attributeOverlappingIntervals([
      {
        id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
        bookId: "book-a",
        startedAt: aStart,
        creditedUntil: new Date("2026-01-01T10:20:00.000Z"),
      },
      {
        id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
        bookId: "book-b",
        startedAt: bStart,
        creditedUntil: new Date("2026-01-01T10:15:00.000Z"),
      },
    ]);
    const byBook = new Map<string, number>();
    for (const slice of slices) {
      byBook.set(slice.bookId, (byBook.get(slice.bookId) ?? 0) + slice.seconds);
    }
    // 10:00–10:05 → A (5m), 10:05–10:15 → B (10m), 10:15–10:20 → A (5m)
    expect(byBook.get("book-a")).toBe(10 * 60);
    expect(byBook.get("book-b")).toBe(10 * 60);
    expect([...byBook.values()].reduce((a, b) => a + b, 0)).toBe(20 * 60);
  });

  it("uses session id as a deterministic tie-breaker", () => {
    const startedAt = new Date("2026-01-01T10:00:00.000Z");
    const creditedUntil = new Date("2026-01-01T10:10:00.000Z");
    const slices = attributeOverlappingIntervals([
      {
        id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
        bookId: "book-a",
        startedAt,
        creditedUntil,
      },
      {
        id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
        bookId: "book-b",
        startedAt,
        creditedUntil,
      },
    ]);
    expect(slices).toHaveLength(1);
    expect(slices[0]?.bookId).toBe("book-b");
    expect(slices[0]?.seconds).toBe(10 * 60);
  });
});

describe("sessionToInterval", () => {
  it("excludes unfinished legacy sessions", () => {
    expect(
      sessionToInterval({
        id: "1",
        bookId: "b",
        startedAt: new Date(),
        endedAt: null,
        durationSeconds: null,
        lastConfirmedAt: null,
      }),
    ).toBeNull();
  });

  it("keeps completed historical sessions", () => {
    const startedAt = new Date("2026-01-01T10:00:00.000Z");
    const interval = sessionToInterval({
      id: "1",
      bookId: "b",
      startedAt,
      endedAt: new Date("2026-01-01T10:05:00.000Z"),
      durationSeconds: 300,
      lastConfirmedAt: null,
    });
    expect(interval?.creditedUntil.getTime()).toBe(startedAt.getTime() + 300_000);
  });
});

describe("aggregateByCalendarDay", () => {
  it("splits a midnight-crossing browser session", () => {
    const zone = "UTC";
    const start = zonedMidnightUtc("2026-01-02", zone);
    const slices = attributeOverlappingIntervals([
      {
        id: "s1",
        bookId: "b1",
        startedAt: new Date(start.getTime() - 90_000),
        creditedUntil: new Date(start.getTime() + 30_000),
      },
    ]);
    const days = aggregateByCalendarDay(slices, [], zone);
    expect(days.get("2026-01-01")?.browserSeconds).toBe(90);
    expect(days.get("2026-01-02")?.browserSeconds).toBe(30);
  });

  it("adds paper minutes on the log calendar date without overlap detection", () => {
    const days = aggregateByCalendarDay(
      [],
      [
        {
          bookId: "b1",
          loggedAt: new Date("2026-03-01T18:00:00.000Z"),
          minutes: 25,
        },
        {
          bookId: "b1",
          loggedAt: new Date("2026-03-01T20:00:00.000Z"),
          minutes: null,
        },
      ],
      "UTC",
    );
    expect(days.get("2026-03-01")?.paperSeconds).toBe(25 * 60);
    expect(days.get("2026-03-01")?.totalSeconds).toBe(25 * 60);
  });
});

describe("computeStreaks", () => {
  it("allows the current streak to end today or yesterday", () => {
    const totals = new Map([
      ["2026-01-01", 60],
      ["2026-01-02", 120],
      ["2026-01-03", 60],
    ]);
    expect(computeStreaks(totals, "2026-01-03").currentStreak).toBe(3);
    expect(computeStreaks(totals, "2026-01-04").currentStreak).toBe(3);
    expect(computeStreaks(totals, "2026-01-05").currentStreak).toBe(0);
    expect(computeStreaks(totals, "2026-01-03").longestStreak).toBe(3);
  });

  it("requires at least 60 seconds for a streak day", () => {
    const totals = new Map([
      ["2026-01-01", 59],
      ["2026-01-02", 60],
    ]);
    expect(computeStreaks(totals, "2026-01-02").currentStreak).toBe(1);
  });
});

describe("timezone calendar helpers", () => {
  it("formats calendar dates in Asia/Kolkata", () => {
    // 2026-01-01 18:30 UTC is 2026-01-02 00:00 IST
    expect(calendarDateInZone(new Date("2026-01-01T18:30:00.000Z"), "Asia/Kolkata")).toBe(
      "2026-01-02",
    );
  });

  it("splits across a US spring-forward midnight in America/New_York", () => {
    // 2026-03-08 is DST start in US; local midnight still maps cleanly.
    const zone = "America/New_York";
    const start = zonedMidnightUtc("2026-03-09", zone);
    const slices = attributeOverlappingIntervals([
      {
        id: "dst-1",
        bookId: "b1",
        startedAt: new Date(start.getTime() - 120_000),
        creditedUntil: new Date(start.getTime() + 60_000),
      },
    ]);
    const days = aggregateByCalendarDay(slices, [], zone);
    expect(days.get("2026-03-08")?.browserSeconds).toBe(120);
    expect(days.get("2026-03-09")?.browserSeconds).toBe(60);
    expect(
      (days.get("2026-03-08")?.browserSeconds ?? 0) + (days.get("2026-03-09")?.browserSeconds ?? 0),
    ).toBe(180);
  });

  it("regroups paper logs when the account timezone changes", () => {
    const loggedAt = new Date("2026-01-01T18:30:00.000Z");
    const utcDays = aggregateByCalendarDay([], [{ bookId: "b1", loggedAt, minutes: 10 }], "UTC");
    const istDays = aggregateByCalendarDay(
      [],
      [{ bookId: "b1", loggedAt, minutes: 10 }],
      "Asia/Kolkata",
    );
    expect(utcDays.get("2026-01-01")?.paperSeconds).toBe(600);
    expect(istDays.get("2026-01-02")?.paperSeconds).toBe(600);
  });
});
