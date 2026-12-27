/**
 * Database-backed checks for the yearly goal and the day a book was finished (D129).
 * Same rule as database-integration.test.ts: runs only against an isolated TEST_DATABASE_URL.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { Request } from "express";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import { calendarDateInZone, zonedDayBounds } from "../src/services/timezone.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const enabled = Boolean(testDatabaseUrl) && testDatabaseUrl !== process.env.DATABASE_URL;

// Sign-in has its own tests; here a header names the signed-in user.
vi.mock("../src/middleware/session.js", () => {
  const pass = (_req: unknown, _res: unknown, next: () => void) => {
    next();
  };
  return {
    requireSession: pass,
    requireVerifiedEmail: pass,
    currentUser: (req: Request) => ({ id: req.header("x-test-user") }),
  };
});

type GoalState = {
  year: number;
  goal: { kind: string; target: number } | null;
  progress: { done: number; status: string; behind: number } | null;
};

const ZONE = "Asia/Kolkata";
const thisYear = Number(calendarDateInZone(new Date(), ZONE).slice(0, 4));
const lastYearDay = `${thisYear - 1}-12-31`;

describe.skipIf(!enabled)("yearly goal against a real database", () => {
  let prisma: PrismaClient;
  let server: Server;
  let baseUrl = "";
  let userId = "";
  const userIds: Array<string> = [];

  beforeAll(async () => {
    process.env.DATABASE_URL = testDatabaseUrl;
    ({ prisma } = await import("../src/db.js"));
    const { createApp } = await import("../src/app.js");
    server = createApp().listen(0);
    await new Promise<void>((resolve) => {
      server.once("listening", () => {
        resolve();
      });
    });
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
  });

  // A new reader each time, so counts start at zero and the write limit never bites
  beforeEach(async () => {
    userId = await createUser();
  });

  afterAll(async () => {
    await prisma?.user.deleteMany({ where: { id: { in: userIds } } });
    await new Promise<void>((resolve) => {
      server.close(() => {
        resolve();
      });
    });
    await prisma?.$disconnect();
  });

  async function createUser() {
    const id = crypto.randomUUID();
    await prisma.user.create({
      data: { id, name: "Goal Reader", email: `goal-${id}@example.test`, readingTimezone: ZONE },
    });
    userIds.push(id);
    return id;
  }

  async function createBook(format: "pdf" | "epub" = "pdf", owner = userId) {
    const book = await prisma.book.create({
      data: {
        userId: owner,
        title: "A finished book",
        format,
        storageKey: `test/${crypto.randomUUID()}`,
        byteSize: 1,
        mimeType: format === "pdf" ? "application/pdf" : "application/epub+zip",
        rightsAcknowledgedAt: new Date(),
        ...(format === "pdf"
          ? { totalPages: 200 }
          : { totalChars: 1000, spineCharCounts: [500, 500] }),
      },
    });
    return book.id;
  }

  async function call<T>(method: string, path: string, body?: unknown, as = userId) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        Origin: process.env.WEB_ORIGIN ?? "http://localhost:3000",
        "x-test-user": as,
        "Idempotency-Key": crypto.randomUUID(),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const text = await response.text();
    return { status: response.status, body: (text ? JSON.parse(text) : null) as T };
  }

  const goalOf = async (as = userId) => (await call<GoalState>("GET", "/activity/goal", undefined, as)).body;
  const finishedAt = async (bookId: string) =>
    (await prisma.book.findUniqueOrThrow({ where: { id: bookId } })).finishedAt;
  const save = async (bookId: string, body: Record<string, unknown>) => {
    expect((await call("PUT", `/books/${bookId}/progress`, body)).status).toBe(200);
  };
  const log = async (bookId: string, body: Record<string, unknown>) => {
    const result = await call<{ offlineLog: { id: string } }>("POST", `/books/${bookId}/offline-log`, body);
    expect(result.status).toBe(201);
    return result.body.offlineLog.id;
  };

  it("sets, changes and removes this year's goal", async () => {
    expect(await goalOf()).toEqual({ year: thisYear, goal: null, progress: null });

    const set = await call<GoalState>("PUT", "/activity/goal", { kind: "books", target: 24 });
    expect(set.status).toBe(200);
    expect(set.body).toMatchObject({ year: thisYear, goal: { kind: "books", target: 24 }, progress: { done: 0 } });

    await call("PUT", "/activity/goal", { kind: "hours", target: 100 });
    expect((await goalOf()).goal).toEqual({ kind: "hours", target: 100 });
    expect(await prisma.readingGoal.count({ where: { userId } })).toBe(1);

    expect((await call("DELETE", "/activity/goal")).status).toBe(204);
    expect((await call("DELETE", "/activity/goal")).status).toBe(204);
    expect((await goalOf()).goal).toBeNull();
  });

  it("refuses goals that make no sense", async () => {
    for (const body of [
      { kind: "books", target: 0 },
      { kind: "books", target: 1001 },
      { kind: "hours", target: 8761 },
      { kind: "books", target: 2.5 },
      { kind: "pages", target: 10 },
      { target: 10 },
    ]) {
      const result = await call<{ error: { code: string } }>("PUT", "/activity/goal", body);
      expect(result.status).toBe(400);
      expect(result.body.error.code).toBe("VALIDATION_ERROR");
    }
    expect((await goalOf()).goal).toBeNull();
  });

  it("keeps readers apart, and last year's goal out of this year", async () => {
    await call("PUT", "/activity/goal", { kind: "books", target: 5 });
    await prisma.readingGoal.create({
      data: { userId, year: thisYear - 1, kind: "books", target: 99 },
    });
    const bookId = await createBook();
    await save(bookId, { position: { page: 200 }, intentional: true });
    expect(await goalOf()).toMatchObject({ goal: { target: 5 }, progress: { done: 1 } });

    const stranger = await createUser();
    expect((await goalOf(stranger)).goal).toBeNull();
    await call("PUT", "/activity/goal", { kind: "books", target: 3 }, stranger);
    expect(await goalOf(stranger)).toMatchObject({ goal: { target: 3 }, progress: { done: 0 } });
    await call("DELETE", "/activity/goal", undefined, stranger);

    expect((await goalOf()).goal).toEqual({ kind: "books", target: 5 });
    await call("DELETE", "/activity/goal");
    expect(await prisma.readingGoal.count({ where: { userId, year: thisYear - 1 } })).toBe(1);
  });

  it.each([
    ["Save progress", { position: { page: 200 }, intentional: true }],
    ["auto-save", { position: { page: 200 } }],
  ])("remembers the first finish from %s, and never clears it", async (_name, atEnd) => {
    const bookId = await createBook();
    await save(bookId, { position: { page: 199 } });
    expect(await finishedAt(bookId)).toBeNull();
    await save(bookId, atEnd);
    const first = await finishedAt(bookId);
    expect(first).toBeInstanceOf(Date);

    await save(bookId, { position: { page: 3 }, intentional: true });
    expect(await finishedAt(bookId)).toEqual(first);
    await save(bookId, { position: { page: 200 }, intentional: true });
    expect(await finishedAt(bookId)).toEqual(first);
  });

  it("does not finish a book by skimming to its end", async () => {
    const bookId = await createBook();
    await save(bookId, { position: { page: 5 } });
    await save(bookId, { position: { page: 200 }, raiseFurthest: false });
    expect(await finishedAt(bookId)).toBeNull();
  });

  it("finishes an EPUB at its last character", async () => {
    const bookId = await createBook("epub");
    await save(bookId, { position: { spineIndex: 1, charOffset: 500 } });
    expect(await finishedAt(bookId)).toBeInstanceOf(Date);
  });

  it("counts a paper log in the year it was read", async () => {
    await call("PUT", "/activity/goal", { kind: "books", target: 5 });
    const lastYear = await createBook();
    const today = await createBook();
    const lastYearLog = await log(lastYear, { page: 200, date: lastYearDay });
    await log(today, { page: 200 });
    const day = zonedDayBounds(lastYearDay, ZONE);
    const finished = await finishedAt(lastYear);
    expect(finished! >= day.start && finished! < day.end).toBe(true);
    expect((await goalOf()).progress?.done).toBe(1);

    // The date was wrong: the finish moves with it
    const date = calendarDateInZone(new Date(), ZONE);
    expect((await call("PATCH", `/books/${lastYear}/offline-logs/${lastYearLog}`, { date })).status).toBe(200);
    expect((await goalOf()).progress?.done).toBe(2);
  });

  it("follows a corrected or deleted log, but not a finish made in the app", async () => {
    const wrong = await createBook();
    const wrongLog = await log(wrong, { page: 200 });
    expect(await finishedAt(wrong)).toBeInstanceOf(Date);
    await call("PATCH", `/books/${wrong}/offline-logs/${wrongLog}`, { page: 20 });
    expect(await finishedAt(wrong)).toBeNull();
    await call("PATCH", `/books/${wrong}/offline-logs/${wrongLog}`, { page: 200 });
    expect(await finishedAt(wrong)).toBeInstanceOf(Date);
    // Its only progress goes with it, and so does the finish
    await call("DELETE", `/books/${wrong}/offline-logs/${wrongLog}`);
    expect(await finishedAt(wrong)).toBeNull();

    const read = await createBook();
    await save(read, { position: { page: 200 }, intentional: true });
    const first = await finishedAt(read);
    const extra = await log(read, { page: 200, date: lastYearDay });
    await call("DELETE", `/books/${read}/offline-logs/${extra}`);
    expect(await finishedAt(read)).toEqual(first);
  });

  it("adds up app and paper hours of this year only", async () => {
    await call("PUT", "/activity/goal", { kind: "hours", target: 1000 });
    const bookId = await createBook();
    const { start } = zonedDayBounds(`${thisYear}-01-01`, ZONE);
    const at = (minutes: number) => new Date(start.getTime() + minutes * 60_000);
    // 30 minutes before New Year's midnight, 60 after it
    await prisma.readingSession.create({
      data: { userId, bookId, startedAt: at(-30), lastConfirmedAt: at(60), endedAt: at(60), durationSeconds: 5400 },
    });
    await prisma.offlineLog.createMany({
      data: [
        { userId, bookId, position: { page: 5 }, loggedAt: at(-600), minutes: 300 },
        { userId, bookId, position: { page: 9 }, loggedAt: at(5), minutes: 90 },
      ],
    });
    expect((await goalOf()).progress?.done).toBe(2.5);
  });

  it("goes away with the account", async () => {
    await call("PUT", "/activity/goal", { kind: "books", target: 5 });
    await prisma.user.delete({ where: { id: userId } });
    expect(await prisma.readingGoal.count({ where: { userId } })).toBe(0);
  });
});
