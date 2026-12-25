/**
 * Database-backed checks for the audit fixes (D117-D122): real sessions, real routes, fake storage.
 * Same rule as database-integration.test.ts: runs only against an isolated TEST_DATABASE_URL.
 */
import { createHmac } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { PDFDocument } from "pdf-lib";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import type * as Cleanup from "../src/jobs/cleanup.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const enabled = Boolean(testDatabaseUrl) && testDatabaseUrl !== process.env.DATABASE_URL;
const SECRET = "hardening-test-secret-with-at-least-32-characters";

const { objects } = vi.hoisted(() => ({ objects: new Map<string, Uint8Array>() }));
vi.mock("../src/storage.js", () => ({
  isStorageConfigured: () => true,
  presignUpload: async (key: string) => `https://storage.test/${key}`,
  presignDownload: async (key: string, expires: number, signedAt?: Date) =>
    `https://storage.test/${key}?expires=${expires}&at=${signedAt?.getTime() ?? "now"}`,
  headObjectSize: async (key: string) => objects.get(key)?.byteLength ?? null,
  getObjectBytes: async (key: string) => new Uint8Array(objects.get(key)!),
  copyObject: async (from: string, to: string) => {
    objects.set(to, objects.get(from)!);
  },
  putObject: async (key: string, bytes: Uint8Array) => {
    objects.set(key, bytes);
  },
  deleteObject: async (key: string) => {
    objects.delete(key);
  },
  async *listObjectKeys() {},
}));

describe.skipIf(!enabled)("audit fixes against a real database", () => {
  let prisma: PrismaClient;
  let cleanup: typeof Cleanup;
  let server: Server;
  let origin = "";
  let userId = "";
  let cookie = "";
  const userIds: Array<string> = [];

  beforeAll(async () => {
    process.env.DATABASE_URL = testDatabaseUrl;
    process.env.BETTER_AUTH_SECRET = SECRET;
    ({ prisma } = await import("../src/db.js"));
    cleanup = await import("../src/jobs/cleanup.js");
    const { createApp } = await import("../src/app.js");
    server = createApp().listen(0);
    await new Promise<void>((resolve) => {
      server.once("listening", () => resolve());
    });
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  // A new reader each time keeps the per-user rate limits out of the way
  beforeEach(async () => {
    ({ userId, cookie } = await createReader());
  });

  afterAll(async () => {
    await prisma?.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma?.pendingObjectDelete.deleteMany({
      where: { OR: userIds.map((id) => ({ storageKey: { startsWith: `users/${id}/` } })) },
    });
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
    await prisma?.$disconnect();
  });

  async function createReader() {
    const id = crypto.randomUUID();
    await prisma.user.create({
      data: { id, name: "Reader", email: `hardening-${id}@example.test`, emailVerified: true },
    });
    userIds.push(id);
    return { userId: id, cookie: (await signIn(id)).cookie };
  }

  async function signIn(id: string, data: { expiresAt?: Date; userAgent?: string } = {}) {
    const token = crypto.randomUUID();
    const session = await prisma.session.create({
      data: {
        token,
        userId: id,
        expiresAt: data.expiresAt ?? new Date(Date.now() + 7 * 86_400_000),
        userAgent: data.userAgent ?? null,
      },
    });
    const signature = createHmac("sha256", SECRET).update(token).digest("base64");
    return {
      id: session.id,
      cookie: `better-auth.session_token=${encodeURIComponent(`${token}.${signature}`)}`,
    };
  }

  function send(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    return fetch(`${origin}${path}`, {
      method,
      headers: { "Content-Type": "application/json", cookie, ...headers },
      ...(body === undefined ? {} : { body: typeof body === "string" ? body : JSON.stringify(body) }),
    });
  }
  type Named = { id: string; body?: string; coverUrl?: string };
  type Answer = {
    error: { code: string };
    sessions: Array<{ id: string; label: string; current: boolean }>;
    device: Named;
    book: Named;
    books: Array<Named>;
    highlight: Named;
    note: Named;
    notes: Array<Named>;
    offlineLog: Named;
    progress: { syncVersion: number; currentPosition: unknown; furthestPosition: unknown };
    cursor: number;
    hasMore: boolean;
    uploadId: string;
    uploadUrl: string;
  };
  const json = async (response: Response) => (await response.json()) as Answer;
  const code = async (response: Response) => (await json(response)).error.code;

  function createBook(data: Record<string, unknown> = {}) {
    return prisma.book.create({
      data: {
        userId,
        title: "Middlemarch",
        format: "pdf",
        totalPages: 500,
        storageKey: `test/${crypto.randomUUID()}`,
        byteSize: 1,
        mimeType: "application/pdf",
        rightsAcknowledgedAt: new Date(),
        ...data,
      },
    });
  }

  describe("requests", () => {
    it("refuses huge sign-in bodies and bad input with a 4xx, never a 500", async () => {
      const big = JSON.stringify({ email: "a@example.test", password: "x".repeat(40_000) });
      expect((await send("POST", "/api/auth/sign-in/email", big)).status).toBe(413);

      const book = await createBook();
      const path = `/api/v1/books/${book.id}`;
      expect((await send("PATCH", path, { title: "a\u0000b" })).status).toBe(400);
      expect((await send("PATCH", path, "{}", { "Content-Type": "application/json; charset=foo" })).status).toBe(415);
      expect((await send("PATCH", path, "{}", { "Content-Encoding": "foo" })).status).toBe(415);
      expect((await send("GET", "/api/v1/books/%E0%A4%A")).status).toBe(400);
      expect((await send("GET", "/api/auth/%E0%A4%A")).status).toBe(400);
      expect((await send("GET", "/api/v1/sync?since=10000000000")).status).toBe(400);
    });

    it("only accepts changes from our own pages", async () => {
      const book = await createBook();
      const refused = await send("DELETE", `/api/v1/books/${book.id}`, undefined, { origin: "https://evil.test" });
      expect(await code(refused)).toBe("INVALID_ORIGIN");
      expect(await prisma.book.count({ where: { id: book.id } })).toBe(1);
    });

    it("answers a year-1 date at once", async () => {
      const started = performance.now();
      expect(await code(await send("GET", "/api/v1/activity/days/0001-01-01"))).toBe("INVALID_DATE");
      expect(performance.now() - started).toBeLessThan(2000);
    });
  });

  describe("signed-in browsers", () => {
    it("lists them and really signs one out", async () => {
      const phone = await signIn(userId, { userAgent: "Mozilla/5.0 (iPhone) Version/18 Safari/604" });
      const { sessions } = await json(await send("GET", "/api/v1/account/sessions"));
      expect(sessions).toHaveLength(2);
      expect(sessions.find((s) => s.id === phone.id)).toMatchObject({
        label: "Safari on iPhone",
        current: false,
      });
      const current = sessions.find((s) => s.current);
      expect(await code(await send("DELETE", `/api/v1/account/sessions/${current?.id}`))).toBe("CURRENT_SESSION");

      expect((await send("DELETE", `/api/v1/account/sessions/${phone.id}`)).status).toBe(204);
      expect((await send("GET", "/api/v1/me", undefined, { cookie: phone.cookie })).status).toBe(401);
      expect((await send("GET", "/api/v1/me")).status).toBe(200);
    });

    it("can't touch someone else's", async () => {
      const other = await createReader();
      const { id } = await prisma.session.findFirstOrThrow({ where: { userId: other.userId } });
      expect((await send("DELETE", `/api/v1/account/sessions/${id}`)).status).toBe(404);
      expect(await prisma.session.count({ where: { id } })).toBe(1);
    });

    it("passes on the longer-lived cookie, so active readers stay signed in", async () => {
      const old = await signIn(userId, { expiresAt: new Date(Date.now() + 2 * 86_400_000) });
      const response = await send("GET", "/api/v1/me", undefined, { cookie: old.cookie });
      expect(response.headers.getSetCookie().join()).toContain("better-auth.session_token=");
    });
  });

  describe("retries", () => {
    it("runs simultaneous copies of one request once", async () => {
      const book = await createBook();
      const key = { "Idempotency-Key": crypto.randomUUID() };
      const note = { body: "Only once", position: { page: 3 } };
      const path = `/api/v1/books/${book.id}/notes`;
      const answers = await Promise.all(Array.from({ length: 6 }, () => send("POST", path, note, key)));
      expect(answers.every((r) => r.status === 201 || r.status === 409)).toBe(true);
      expect(await prisma.note.count({ where: { bookId: book.id } })).toBe(1);

      const replay = await send("POST", path, note, key);
      expect(replay.status).toBe(201);
      expect(await prisma.note.count({ where: { bookId: book.id } })).toBe(1);
      expect(await code(await send("POST", path, { ...note, body: "Other" }, key))).toBe("IDEMPOTENCY_KEY_REUSED");
    });

    it("forgets failures, so the same key can succeed later", async () => {
      const key = { "Idempotency-Key": crypto.randomUUID() };
      const id = crypto.randomUUID();
      const path = `/api/v1/books/${id}/notes`;
      const note = { body: "Later", position: { page: 1 } };
      expect((await send("POST", path, note, key)).status).toBe(404);
      await createBook({ id });
      expect((await send("POST", path, note, key)).status).toBe(201);
    });

    it("lets a key be used again after its first request died", async () => {
      const book = await createBook();
      const { claimIdempotency, fingerprintRequest, settleIdempotency } = await import(
        "../src/services/idempotency.js"
      );
      const print = fingerprintRequest("POST", "/x", { book: book.id });
      const dead = await claimIdempotency(userId, "dead-key-1", print, new Date(Date.now() - 120_000));
      const next = await claimIdempotency(userId, "dead-key-1", print);
      expect([dead.kind, next.kind]).toEqual(["claimed", "claimed"]);
      expect((await claimIdempotency(userId, "dead-key-1", print)).kind).toBe("in_progress");
      // The abandoned request finishing late must not overwrite the new one
      await settleIdempotency((dead as { id: string }).id, 201, { from: "dead" });
      await settleIdempotency((next as { id: string }).id, 201, { from: "next" });
      expect(await claimIdempotency(userId, "dead-key-1", print)).toMatchObject({
        kind: "replay",
        body: { from: "next" },
      });
    });
  });

  describe("reading place", () => {
    it("never ends up behind when saves arrive together", async () => {
      const book = await createBook();
      const pages = [12, 40, 7, 99, 55, 23, 81, 64];
      await Promise.all(
        pages.map((page) => send("PUT", `/api/v1/books/${book.id}/progress`, { position: { page } })),
      );
      const { progress } = await json(await send("GET", `/api/v1/books/${book.id}/progress`));
      expect(progress).toMatchObject({ currentPosition: { page: 99 }, furthestPosition: { page: 99 } });
    });

    it("a save that moved nothing doesn't claim the place for that device", async () => {
      const book = await createBook();
      const register = async (as: string) =>
        (await json(await send("POST", "/api/v1/devices", {}, { "User-Agent": as }))).device.id;
      const [phone, laptop] = [await register("iphone"), await register("firefox")];
      const path = `/api/v1/books/${book.id}/progress`;
      const first = await json(await send("PUT", path, { position: { page: 50 } }, { "X-Device-Id": phone }));
      const second = await json(await send("PUT", path, { position: { page: 10 } }, { "X-Device-Id": laptop }));
      expect(second).toMatchObject({ skippedCurrent: true, progress: { lastDeviceId: phone } });
      expect(second.progress.syncVersion).toBe(first.progress.syncVersion);
    });

    it("editing a 'move back' log keeps the reader moved back", async () => {
      const book = await createBook();
      await send("PUT", `/api/v1/books/${book.id}/progress`, { position: { page: 200 } });
      const key = { "Idempotency-Key": crypto.randomUUID() };
      const log = await json(
        await send("POST", `/api/v1/books/${book.id}/offline-log`, { page: 50, moveCurrentBack: true }, key),
      );
      expect(log.progress.currentPosition).toMatchObject({ page: 50 });
      const edited = await json(
        await send("PATCH", `/api/v1/books/${book.id}/offline-logs/${log.offlineLog.id}`, { page: 60 }),
      );
      expect(edited.progress).toMatchObject({ currentPosition: { page: 60 }, furthestPosition: { page: 200 } });
    });
  });

  describe("notes and sync", () => {
    it("erases the text of deleted notes and highlights", async () => {
      const book = await createBook();
      const key = () => ({ "Idempotency-Key": crypto.randomUUID() });
      const { highlight } = await json(
        await send("POST", `/api/v1/books/${book.id}/highlights`, { position: { page: 1 }, textSnapshot: "secret line" }, key()),
      );
      const { note } = await json(
        await send("POST", `/api/v1/books/${book.id}/notes`, { position: { page: 1 }, body: "secret thought" }, key()),
      );
      expect((await send("DELETE", `/api/v1/highlights/${highlight.id}`, undefined, key())).status).toBe(200);
      expect((await send("DELETE", `/api/v1/notes/${note.id}`, undefined, key())).status).toBe(200);
      const sync = await (await send("GET", "/api/v1/sync?since=0")).text();
      const saved = await prisma.idempotencyRecord.findMany({ where: { userId } });
      expect(JSON.stringify(saved)).not.toContain("secret");
      expect(sync).toContain(note.id);
      expect(sync).not.toContain("secret");
    });

    it("sends big change lists in pages without losing or repeating any", async () => {
      const book = await createBook();
      const total = 1203;
      await prisma.note.createMany({
        data: Array.from({ length: total }, (_, i) => ({
          userId,
          bookId: book.id,
          body: `n${i}`,
          position: { page: 1 },
          syncVersion: i + 1,
        })),
      });
      await prisma.user.update({ where: { id: userId }, data: { syncCounter: total } });
      const seen: Array<string> = [];
      let since = 0;
      for (let page = 0; page < 10; page++) {
        const pull = await json(await send("GET", `/api/v1/sync?since=${since}`));
        seen.push(...pull.notes.map((n) => n.body ?? ""));
        since = pull.cursor;
        if (!pull.hasMore) {break;}
      }
      expect(seen).toEqual(Array.from({ length: total }, (_, i) => `n${i}`));
      expect(since).toBe(total);
    });
  });

  describe("uploads", () => {
    async function pdf(title: string) {
      const doc = await PDFDocument.create();
      doc.setTitle(title);
      doc.addPage();
      return doc.save();
    }
    async function upload(bytes: Uint8Array, name = "book.pdf") {
      const request = await json(
        await send("POST", "/api/v1/books/upload-request", {
          fileName: name,
          size: bytes.byteLength,
          rightsAcknowledged: true,
        }),
      );
      const key = new URL(request.uploadUrl).pathname.slice(1);
      objects.set(key, bytes);
      return { uploadId: request.uploadId, key };
    }

    it("keeps a checked copy that the old upload link can't change", async () => {
      const good = await pdf("The good one");
      const { uploadId, key } = await upload(good);
      const [a, b] = await Promise.all([
        send("POST", "/api/v1/books/finalize", { uploadId }),
        send("POST", "/api/v1/books/finalize", { uploadId }),
      ]);
      expect([a.status, b.status].sort((x, y) => x - y)).toEqual([200, 201]);
      const [first, second] = [await json(a), await json(b)];
      expect(first.book).toMatchObject({ title: "The good one", totalPages: 1 });
      expect(second.book.id).toBe(first.book.id);

      objects.set(key, new TextEncoder().encode("swapped after the check"));
      const saved = await prisma.book.findUniqueOrThrow({ where: { id: first.book.id } });
      expect(saved.storageKey).not.toBe(key);
      expect(objects.get(saved.storageKey)).toEqual(good);
      const later = await prisma.pendingObjectDelete.findUniqueOrThrow({ where: { storageKey: key } });
      expect(later.nextAttemptAt.getTime()).toBeGreaterThan(Date.now() + 10 * 60_000);
    });

    it("lets an unconfirmed email account upload, but not go public (D117)", async () => {
      await prisma.user.update({ where: { id: userId }, data: { emailVerified: false } });
      const asked = await send("POST", "/api/v1/books/upload-request", {
        fileName: "book.pdf",
        size: 1000,
        rightsAcknowledged: true,
      });
      expect(asked.ok).toBe(true);
      const shared = await send("PATCH", "/api/v1/showcase", { enabled: true });
      expect(shared.status).toBe(403);
      expect(await code(shared)).toBe("EMAIL_NOT_VERIFIED");
    });

    it("refuses a fake PDF, frees its quota and keeps no copy", async () => {
      const { uploadId, key } = await upload(new TextEncoder().encode("not a book at all"));
      expect(await code(await send("POST", "/api/v1/books/finalize", { uploadId }))).toBe("UNSUPPORTED_FORMAT");
      expect(await prisma.pendingUpload.count({ where: { userId } })).toBe(0);
      expect([...objects.keys()].filter((k) => k.startsWith(`users/${userId}/`))).toEqual([key]);
    });

    it("cancels an unfinished upload, and only the owner's", async () => {
      const { uploadId } = await upload(await pdf("Never mind"));
      const other = await createReader();
      await send("DELETE", `/api/v1/books/uploads/${uploadId}`, undefined, { cookie: other.cookie });
      expect(await prisma.pendingUpload.count({ where: { id: uploadId } })).toBe(1);
      expect((await send("DELETE", `/api/v1/books/uploads/${uploadId}`)).status).toBe(204);
      expect(await prisma.pendingUpload.count({ where: { id: uploadId } })).toBe(0);
      expect((await send("POST", "/api/v1/books/finalize", { uploadId })).status).toBe(404);
    });

    it("gives covers a link that stays the same within the hour", async () => {
      await createBook({ coverStorageKey: `users/${userId}/cover.jpg` });
      const read = async () => (await json(await send("GET", "/api/v1/books"))).books[0]?.coverUrl;
      const first = await read();
      expect(first).toContain("cover.jpg?expires=7200");
      expect(await read()).toBe(first);
    });
  });

  it("clears out old rows and keeps the recent ones", async () => {
    const book = await createBook();
    const old = new Date(Date.now() - 100 * 86_400_000);
    const event = { userId, bookId: book.id, type: "note.created", payload: {} };
    await prisma.activityEvent.createMany({ data: [{ ...event, createdAt: old }, event] });
    await signIn(userId, { expiresAt: new Date(Date.now() - 1000) });
    await cleanup.purgeOldRows();
    expect(await prisma.activityEvent.count({ where: { userId } })).toBe(1);
    expect(await prisma.session.count({ where: { userId } })).toBe(1);
  });
});
