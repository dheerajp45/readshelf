/**
 * Database-backed checks for logging, editing and undoing offline reading (D114).
 * Same rule as database-integration.test.ts: runs only against an isolated TEST_DATABASE_URL.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { Request } from "express";
import type { PrismaClient } from "../src/generated/prisma/client.js";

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

type Progress = {
  currentPosition: Record<string, number>;
  furthestPosition: Record<string, number>;
  percentComplete: number;
} | null;

describe.skipIf(!enabled)("offline logs against a real database", () => {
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
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/books`;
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
      data: { id, name: "Log Reader", email: `logs-${id}@example.test` },
    });
    userIds.push(id);
    return id;
  }

  async function createBook(format: "pdf" | "epub" = "pdf") {
    const book = await prisma.book.create({
      data: {
        userId,
        title: "Paper copy",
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
    const response = await fetch(`${baseUrl}/${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        Origin: process.env.WEB_ORIGIN ?? "http://localhost:3000",
        "x-test-user": as,
        "Idempotency-Key": crypto.randomUUID(),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, body: (await response.json()) as T };
  }

  const log = async (bookId: string, body: Record<string, unknown>) => {
    const result = await call<{ offlineLog: { id: string }; progress: Progress }>(
      "POST",
      `${bookId}/offline-log`,
      body,
    );
    expect(result.status).toBe(201);
    return result.body;
  };
  const progressOf = async (bookId: string) =>
    (await call<{ progress: Progress }>("GET", `${bookId}/progress`)).body.progress;

  it("fixes a wrong page and puts the place and percent right", async () => {
    const bookId = await createBook();
    await log(bookId, { page: 40 });
    const wrong = await log(bookId, { page: 180, minutes: 30 });
    expect(wrong.progress).toMatchObject({ percentComplete: 90 });

    const fixed = await call<{ progress: Progress }>(
      "PATCH",
      `${bookId}/offline-logs/${wrong.offlineLog.id}`,
      { page: 80, minutes: 45, note: "typo", date: "2026-01-15" },
    );
    expect(fixed.status).toBe(200);
    expect(fixed.body.progress).toMatchObject({
      currentPosition: { page: 80 },
      furthestPosition: { page: 80 },
      percentComplete: 40,
    });
    const list = await call<{ logs: Array<unknown> }>("GET", `${bookId}/offline-logs`);
    expect(list.body.logs).toHaveLength(2);
    expect(list.body.logs).toContainEqual({
      id: wrong.offlineLog.id,
      date: "2026-01-15",
      minutes: 45,
      note: "typo",
      page: 80,
      paperPage: null,
      percent: 40,
    });

    await call("DELETE", `${bookId}/offline-logs/${wrong.offlineLog.id}`);
    expect(await progressOf(bookId)).toMatchObject({
      currentPosition: { page: 40 },
      percentComplete: 20,
    });
  });

  it("deletes logs in any order without bringing back a deleted place", async () => {
    const bookId = await createBook();
    const first = await log(bookId, { page: 40 });
    const second = await log(bookId, { page: 90 });
    const third = await log(bookId, { page: 120 });

    await call("DELETE", `${bookId}/offline-logs/${second.offlineLog.id}`);
    expect(await progressOf(bookId)).toMatchObject({ currentPosition: { page: 120 } });
    await call("DELETE", `${bookId}/offline-logs/${third.offlineLog.id}`);
    expect(await progressOf(bookId)).toMatchObject({ currentPosition: { page: 40 } });
    await call("DELETE", `${bookId}/offline-logs/${first.offlineLog.id}`);
    expect(await progressOf(bookId)).toBeNull();
  });

  it("never moves a place reached in the app after the log", async () => {
    const bookId = await createBook();
    const only = await log(bookId, { page: 40 });
    await call("PUT", `${bookId}/progress`, { position: { page: 60 } });
    await call("DELETE", `${bookId}/offline-logs/${only.offlineLog.id}`);
    expect(await progressOf(bookId)).toMatchObject({
      currentPosition: { page: 60 },
      furthestPosition: { page: 60 },
    });
  });

  it("remembers the paper copy's page count for EPUBs", async () => {
    const bookId = await createBook("epub");
    const missing = await call("POST", `${bookId}/offline-log`, { paperPage: 30 });
    expect(missing.status).toBe(400);
    await log(bookId, { paperPage: 30, paperPages: 300 });
    const second = await log(bookId, { paperPage: 180 });
    expect(second.progress).toMatchObject({
      currentPosition: { spineIndex: 1, charOffset: 100 },
      percentComplete: 60,
    });
    expect(second.progress!.currentPosition).not.toHaveProperty("paperPage");
    const list = await call<{ paperPages: number; logs: Array<{ paperPage: number }> }>(
      "GET",
      `${bookId}/offline-logs`,
    );
    expect(list.body.paperPages).toBe(300);
    expect(list.body.logs.map((entry) => entry.paperPage).sort((a, b) => b - a)).toEqual([180, 30]);
  });

  it("hides another reader's logs", async () => {
    const bookId = await createBook();
    const mine = await log(bookId, { page: 40 });
    const stranger = await createUser();
    const path = `${bookId}/offline-logs`;
    expect((await call("GET", path, undefined, stranger)).status).toBe(404);
    expect((await call("PATCH", `${path}/${mine.offlineLog.id}`, { page: 1 }, stranger)).status).toBe(404);
    expect((await call("DELETE", `${path}/${mine.offlineLog.id}`, undefined, stranger)).status).toBe(404);
    expect(await progressOf(bookId)).toMatchObject({ currentPosition: { page: 40 } });
  });
});
