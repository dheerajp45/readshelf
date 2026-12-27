/**
 * The export routes against a real database (D124): sessions, ownership, deleted rows.
 * Same rule as database-integration.test.ts: runs only against an isolated TEST_DATABASE_URL.
 */
import { createHmac } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "../src/generated/prisma/client.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const enabled = Boolean(testDatabaseUrl) && testDatabaseUrl !== process.env.DATABASE_URL;
const SECRET = "export-test-secret-with-at-least-32-characters";

// The first request loads the whole app, which can pass the default 5 s on a busy machine
describe.skipIf(!enabled)("highlight export against a real database", { timeout: 30_000 }, () => {
  let prisma: PrismaClient;
  let server: Server;
  let origin = "";
  const userIds: Array<string> = [];

  beforeAll(async () => {
    process.env.DATABASE_URL = testDatabaseUrl;
    process.env.BETTER_AUTH_SECRET = SECRET;
    ({ prisma } = await import("../src/db.js"));
    const { createApp } = await import("../src/app.js");
    server = createApp().listen(0);
    await new Promise<void>((resolve) => {
      server.once("listening", () => resolve());
    });
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await prisma?.user.deleteMany({ where: { id: { in: userIds } } });
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
    await prisma?.$disconnect();
  });

  async function createReader() {
    const id = crypto.randomUUID();
    await prisma.user.create({
      data: { id, name: "Reader", email: `export-${id}@example.test`, emailVerified: true },
    });
    userIds.push(id);
    const token = crypto.randomUUID();
    await prisma.session.create({
      data: { token, userId: id, expiresAt: new Date(Date.now() + 86_400_000) },
    });
    const signature = createHmac("sha256", SECRET).update(token).digest("base64");
    return {
      id,
      cookie: `better-auth.session_token=${encodeURIComponent(`${token}.${signature}`)}`,
    };
  }

  async function createBook(userId: string, title: string) {
    return prisma.book.create({
      data: {
        userId,
        title,
        format: "pdf",
        storageKey: `export/${crypto.randomUUID()}`,
        byteSize: 1000,
        mimeType: "application/pdf",
        totalPages: 100,
        rightsAcknowledgedAt: new Date(),
      },
    });
  }

  async function annotate(userId: string, bookId: string, word: string) {
    const own = { userId, bookId };
    const kept = await prisma.highlight.create({
      data: { ...own, position: { page: 2 }, textSnapshot: `${word} highlight` },
    });
    await prisma.highlight.create({
      data: {
        ...own,
        position: { page: 3 },
        textSnapshot: `${word} removed`,
        deletedAt: new Date(),
      },
    });
    await prisma.note.create({ data: { ...own, highlightId: kept.id, body: `=${word} note` } });
    await prisma.note.create({
      data: { ...own, position: { page: 4 }, body: `${word} erased`, deletedAt: new Date() },
    });
    await prisma.bookmark.create({
      data: { ...own, position: { page: 5 }, label: `${word} mark` },
    });
  }

  const get = (path: string, cookie = "") =>
    fetch(`${origin}/api/v1${path}`, { headers: { cookie } });

  it("sends one book as a file, without deleted rows", async () => {
    const reader = await createReader();
    const book = await createBook(reader.id, "Walden");
    await annotate(reader.id, book.id, "alpha");

    const markdown = await get(`/books/${book.id}/export?format=md`, reader.cookie);
    expect(markdown.status).toBe(200);
    expect(markdown.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(markdown.headers.get("content-disposition")).toBe(
      'attachment; filename="Walden-highlights.md"',
    );
    expect(markdown.headers.get("cache-control")).toBe("private, no-store");
    const text = await markdown.text();
    expect(text).toContain("> alpha highlight");
    expect(text).toContain("**Note:** =alpha note");
    expect(text).toContain("- Page 5: alpha mark");
    expect(text).not.toContain("removed");
    expect(text).not.toContain("erased");

    const csv = await get(`/books/${book.id}/export?format=csv`, reader.cookie);
    expect(csv.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(await csv.text()).toContain(`"alpha highlight","'=alpha note"`);
  });

  it("hides another reader's book and leaves it out of the library file", async () => {
    const owner = await createReader();
    const other = await createReader();
    const theirs = await createBook(owner.id, "Private");
    await annotate(owner.id, theirs.id, "secret");
    const mine = await createBook(other.id, "Mine");
    await annotate(other.id, mine.id, "own");

    const denied = await get(`/books/${theirs.id}/export?format=md`, other.cookie);
    expect(denied.status).toBe(404);
    expect(await denied.json()).toMatchObject({ error: { code: "BOOK_NOT_FOUND" } });

    const all = await get("/export?format=md", other.cookie);
    expect(all.headers.get("content-disposition")).toBe(
      'attachment; filename="readshelf-highlights.md"',
    );
    const text = await all.text();
    expect(text).toContain("## Mine");
    expect(text).not.toContain("secret");
    expect(text).not.toContain("Private");
  });

  it("needs a session and a known format", async () => {
    const reader = await createReader();
    expect((await get("/export?format=md")).status).toBe(401);
    expect((await get("/books/not-a-book/export?format=md", reader.cookie)).status).toBe(404);
    const wrong = await get("/export?format=pdf", reader.cookie);
    expect(wrong.status).toBe(400);
    expect(await wrong.json()).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
  });
});
