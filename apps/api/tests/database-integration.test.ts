/**
 * Database-backed checks for session concurrency and private analytics (D109, D110).
 *
 * Runs only when TEST_DATABASE_URL names an isolated database that differs from the
 * application DATABASE_URL. The isolated database must already have the migrations applied.
 * Fixtures use generated ids and are removed afterwards.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import type * as ReadingSessions from "../src/services/reading-sessions.js";
import type * as ReadingAnalytics from "../src/services/reading-analytics.js";
import type * as ReadingActivity from "../src/services/reading-activity.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const applicationDatabaseUrl = process.env.DATABASE_URL;
const enabled = Boolean(testDatabaseUrl) && testDatabaseUrl !== applicationDatabaseUrl;

describe.skipIf(!enabled)("database integration (isolated TEST_DATABASE_URL)", () => {
  let prisma: PrismaClient;
  let sessions: typeof ReadingSessions;
  let analytics: typeof ReadingAnalytics;
  let activity: typeof ReadingActivity;
  let server: Server;
  let baseUrl = "";
  const userIds: Array<string> = [];

  beforeAll(async () => {
    process.env.DATABASE_URL = testDatabaseUrl;
    ({ prisma } = await import("../src/db.js"));
    sessions = await import("../src/services/reading-sessions.js");
    analytics = await import("../src/services/reading-analytics.js");
    activity = await import("../src/services/reading-activity.js");
    const { createApp } = await import("../src/app.js");
    server = createApp().listen(0);
    await new Promise<void>((resolve) => {
      server.once("listening", () => {
        resolve();
      });
    });
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    if (prisma && userIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    if (server) {
      await new Promise<void>((resolve) => {
        server.close(() => {
          resolve();
        });
      });
    }
    await prisma?.$disconnect();
  });

  async function createUser(extra: { showcaseEnabled?: boolean; showcaseUsername?: string; shareReadingActivity?: boolean } = {}) {
    const id = crypto.randomUUID();
    await prisma.user.create({
      data: {
        id,
        name: "Integration Reader",
        email: `integration-${id}@example.test`,
        ...extra,
      },
    });
    userIds.push(id);
    return id;
  }

  async function createBook(userId: string, title: string, format: "pdf" | "epub" = "pdf") {
    return prisma.book.create({
      data: {
        userId,
        title,
        format,
        storageKey: `integration/${crypto.randomUUID()}`,
        byteSize: 1000,
        mimeType: format === "pdf" ? "application/pdf" : "application/epub+zip",
        totalPages: format === "pdf" ? 100 : null,
        totalChars: format === "epub" ? 5000 : null,
        rightsAcknowledgedAt: new Date(),
      },
    });
  }

  it("creates one logical session for concurrent duplicate starts", async () => {
    const userId = await createUser();
    const book = await createBook(userId, "Concurrent");
    const key = crypto.randomUUID();
    const results = await Promise.all(
      [0, 1, 2].map(() =>
        prisma.$transaction((tx) =>
          sessions.startReadingSession(tx, { userId, bookId: book.id, clientSessionKey: key }),
        ),
      ),
    );
    expect(new Set(results.map((result) => result.session.id)).size).toBe(1);
    expect(await prisma.readingSession.count({ where: { userId } })).toBe(1);
  });

  it("rejects a client session key reused for another book", async () => {
    const userId = await createUser();
    const first = await createBook(userId, "First");
    const second = await createBook(userId, "Second");
    const key = crypto.randomUUID();
    await prisma.$transaction((tx) =>
      sessions.startReadingSession(tx, { userId, bookId: first.id, clientSessionKey: key }),
    );
    await expect(
      prisma.$transaction((tx) =>
        sessions.startReadingSession(tx, { userId, bookId: second.id, clientSessionKey: key }),
      ),
    ).rejects.toMatchObject({ code: "SESSION_KEY_CONFLICT" });
  });

  it("does not double-credit overlapping checkpoints", async () => {
    const userId = await createUser();
    const book = await createBook(userId, "Checkpoints");
    const started = await prisma.$transaction((tx) =>
      sessions.startReadingSession(tx, { userId, bookId: book.id }),
    );
    await prisma.readingSession.update({
      where: { id: started.session.id },
      data: {
        startedAt: new Date(Date.now() - 30_000),
        lastConfirmedAt: new Date(Date.now() - 10_000),
      },
    });
    await Promise.all(
      [0, 1].map(() =>
        prisma.$transaction((tx) =>
          sessions.checkpointReadingSession(tx, {
            userId,
            bookId: book.id,
            sessionId: started.session.id,
            sequence: 1,
          }),
        ),
      ),
    );
    const row = await prisma.readingSession.findUniqueOrThrow({ where: { id: started.session.id } });
    expect(row.checkpointSeq).toBe(1);
    expect(row.durationSeconds ?? 0).toBeLessThanOrEqual(31);
  });

  it("keeps confirmed time consistent when end and checkpoint race", async () => {
    const userId = await createUser();
    const book = await createBook(userId, "Race");
    const started = await prisma.$transaction((tx) =>
      sessions.startReadingSession(tx, { userId, bookId: book.id }),
    );
    await prisma.readingSession.update({
      where: { id: started.session.id },
      data: {
        startedAt: new Date(Date.now() - 20_000),
        lastConfirmedAt: new Date(Date.now() - 5000),
      },
    });
    await Promise.all([
      prisma.$transaction((tx) =>
        sessions.checkpointReadingSession(tx, {
          userId,
          bookId: book.id,
          sessionId: started.session.id,
          sequence: 1,
        }),
      ),
      prisma.$transaction((tx) =>
        sessions.endReadingSession(tx, { userId, bookId: book.id, sessionId: started.session.id }),
      ),
    ]);
    const row = await prisma.readingSession.findUniqueOrThrow({ where: { id: started.session.id } });
    expect(row.endedAt).not.toBeNull();
    expect(row.durationSeconds ?? 0).toBeGreaterThanOrEqual(15);
    expect(row.durationSeconds ?? 0).toBeLessThanOrEqual(22);
  });

  it("keeps the session when one check-in was missed", async () => {
    const userId = await createUser();
    const book = await createBook(userId, "One missed");
    const { session } = await prisma.$transaction((tx) =>
      sessions.startReadingSession(tx, { userId, bookId: book.id }),
    );
    const start = new Date(Date.now() - 125_000);
    await prisma.readingSession.update({
      where: { id: session.id },
      data: { startedAt: start, lastConfirmedAt: start },
    });
    const result = await prisma.$transaction((tx) =>
      sessions.checkpointReadingSession(tx, { userId, bookId: book.id, sessionId: session.id, sequence: 1 }),
    );
    expect(result).toMatchObject({ advanced: true, closedForGap: false });
    expect(result.session.durationSeconds).toBeGreaterThanOrEqual(125);
  });

  it("does not credit a gap longer than 150 seconds", async () => {
    const userId = await createUser();
    const book = await createBook(userId, "Gap");
    const started = await prisma.$transaction((tx) =>
      sessions.startReadingSession(tx, { userId, bookId: book.id }),
    );
    const lastConfirmedAt = new Date(Date.now() - 180_000);
    await prisma.readingSession.update({
      where: { id: started.session.id },
      data: { startedAt: new Date(lastConfirmedAt.getTime() - 30_000), lastConfirmedAt },
    });
    const result = await prisma.$transaction((tx) =>
      sessions.checkpointReadingSession(tx, {
        userId,
        bookId: book.id,
        sessionId: started.session.id,
        sequence: 1,
      }),
    );
    expect(result.closedForGap).toBe(true);
    expect(result.session.durationSeconds).toBe(30);
  });

  it("counts overlapping browser sessions once", async () => {
    const base = new Date("2026-01-01T10:00:00.000Z");
    const slices = activity.attributeOverlappingIntervals([
      {
        id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
        bookId: "book-a",
        startedAt: base,
        creditedUntil: new Date(base.getTime() + 600_000),
      },
      {
        id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
        bookId: "book-b",
        startedAt: new Date(base.getTime() + 300_000),
        creditedUntil: new Date(base.getTime() + 900_000), // 15 minutes
      },
    ]);
    expect(slices.reduce((sum, slice) => sum + slice.seconds, 0)).toBe(900);
  });

  it("requires authentication for private book analytics", async () => {
    const response = await fetch(`${baseUrl}/api/v1/activity/books`);
    expect(response.status).toBe(401);
  });

  it("rejects impossible calendar dates on the private day endpoint only after authentication", async () => {
    const response = await fetch(`${baseUrl}/api/v1/activity/days/2026-02-31`);
    expect(response.status).toBe(401);
  });

  it("keeps books scoped to their owner and omits deleted books", async () => {
    const owner = await createUser();
    const other = await createUser();
    const kept = await createBook(owner, "Kept");
    const deleted = await createBook(owner, "Deleted");
    await createBook(other, "Other owner");
    await prisma.readingProgress.create({
      data: {
        userId: owner,
        bookId: kept.id,
        currentPosition: { page: 25 },
        furthestPosition: { page: 25 },
        percentComplete: 25,
      },
    });
    await prisma.book.delete({ where: { id: deleted.id } });

    const rows = await prisma.book.findMany({
      where: { userId: owner },
      select: {
        id: true,
        title: true,
        author: true,
        format: true,
        totalPages: true,
        totalChars: true,
        progress: { select: { userId: true, furthestPosition: true, percentComplete: true } },
      },
    });
    const result = analytics.buildActivityBooks(owner, rows);
    expect(result.books.map((book) => book.title)).toEqual(["Kept"]);
    expect(result.pdfProgress.savedPages).toBe(25);
  });

  it("keeps public activity gated and free of private analytics fields", async () => {
    const username = `integration_${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
    const userId = await createUser({
      showcaseEnabled: true,
      showcaseUsername: username,
      shareReadingActivity: false,
    });
    await createBook(userId, "Public check");

    const disabled = await fetch(`${baseUrl}/api/v1/public/showcase/${username}/activity`);
    expect(disabled.status).toBe(404);

    const invalidWhileDisabled = await fetch(
      `${baseUrl}/api/v1/public/showcase/${username}/activity/days/2026-02-31`,
    );
    expect(invalidWhileDisabled.status).toBe(404);

    await prisma.user.update({ where: { id: userId }, data: { shareReadingActivity: true } });
    const enabledResponse = await fetch(`${baseUrl}/api/v1/public/showcase/${username}/activity`);
    expect(enabledResponse.status).toBe(200);
    expect(enabledResponse.headers.get("cache-control")).toBe("no-store");
    const body = (await enabledResponse.json()) as Record<string, unknown>;
    expect(body).not.toHaveProperty("completedBookCount");
    expect(body).not.toHaveProperty("pdfProgress");
    expect(body).not.toHaveProperty("books");

    const invalid = await fetch(
      `${baseUrl}/api/v1/public/showcase/${username}/activity/days/2026-02-31`,
    );
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toEqual({
      error: { code: "INVALID_DATE", message: "Use a valid calendar date like 2026-01-15." },
    });
  });
});
