import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AddressInfo } from "node:net";
import express from "express";

/**
 * D112 custom covers + the account-deletion orphan sweep. Real Express router, in-memory
 * database and storage mocks (same style as google-auth.test.ts).
 */
type BookRow = {
  id: string;
  userId: string;
  title: string;
  author: string | null;
  format: "pdf" | "epub";
  byteSize: number;
  totalPages: number | null;
  totalChars: number | null;
  storageKey: string;
  coverStorageKey: string | null;
  coverByteSize: number;
  createdAt: Date;
  updatedAt: Date;
};

const { db, storage, sessions } = vi.hoisted(() => ({
  sessions: new WeakMap<object, { id: string; emailVerified: boolean }>(),
  db: { users: new Set<string>(), books: [] as Array<Record<string, unknown>> },
  storage: {
    objects: new Map<string, number>(),
    putObject: vi.fn(),
    deleteObject: vi.fn(),
  },
}));

vi.mock("../src/env.js", () => ({
  env: { NODE_ENV: "test", WEB_ORIGIN: "http://localhost:3000" },
  isProduction: false,
}));

vi.mock("../src/middleware/session.js", () => ({
  requireSession: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
    const id = req.get("x-test-user");
    if (!id) {
      next(Object.assign(new Error("no user"), { status: 401 }));
      return;
    }
    sessions.set(req, { id, emailVerified: true });
    next();
  },
  requireVerifiedEmail: (_req: express.Request, _res: express.Response, next: express.NextFunction) => next(),
  currentUser: (req: express.Request) => sessions.get(req),
}));

vi.mock("../src/middleware/rate-limit.js", () => {
  const pass = (_req: unknown, _res: unknown, next: () => void) => next();
  return { uploadLimiter: pass, mutationLimiter: pass, sensitiveLimiter: pass };
});

vi.mock("../src/storage.js", () => ({
  isStorageConfigured: () => true,
  putObject: storage.putObject,
  deleteObject: storage.deleteObject,
  presignUpload: vi.fn(),
  copyObject: vi.fn(),
  presignDownload: vi.fn(async (key: string) => `https://storage.test/${key}`),
  headObjectSize: vi.fn(),
  getObjectBytes: vi.fn(),
  async *listObjectKeys(prefix: string) {
    for (const key of Array.from(storage.objects.keys())) {
      if (key.startsWith(prefix)) {yield key;}
    }
  },
}));

vi.mock("../src/db.js", () => {
  type Where = Record<string, unknown>;
  const matches = (row: Record<string, unknown>, where: Where) =>
    Object.entries(where).every(([key, value]) => row[key] === value);
  const project = (row: Record<string, unknown>, select?: Record<string, unknown>) =>
    select
      ? Object.fromEntries(Object.keys(select).filter((key) => select[key] === true).map((key) => [key, row[key]]))
      : { ...row };
  const prisma = {
    book: {
      findFirst: vi.fn(async ({ where, select }: { where: Where; select?: Record<string, unknown> }) => {
        const row = db.books.find((b) => matches(b, where));
        return row ? project(row, select) : null;
      }),
      findMany: vi.fn(async ({ where, select }: { where: Where; select?: Record<string, unknown> }) =>
        db.books.filter((b) => matches(b, where)).map((b) => project(b, select)),
      ),
      delete: vi.fn(async ({ where }: { where: Where }) => {
        db.books = db.books.filter((b) => !matches(b, where));
      }),
      update: vi.fn(async ({ where, data }: { where: Where; data: Record<string, unknown> }) => {
        const row = db.books.find((b) => matches(b, where));
        if (!row) {throw new Error("Record to update not found");}
        Object.assign(row, data, { updatedAt: new Date() });
        return { ...row };
      }),
    },
    pendingUpload: {
      findMany: vi.fn(async () => []),
    },
    pendingObjectDelete: { upsert: vi.fn() },
    $queryRaw: vi.fn(async (_strings: TemplateStringsArray, userId: string) =>
      db.users.has(userId) ? [{ id: userId }] : [],
    ),
    $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma)),
  };
  return { prisma };
});

import { booksRouter } from "../src/routes/books/index.js";
import { errorHandler } from "../src/errors.js";
import { detectCoverImage } from "../src/services/extract/magic.js";
import { deleteBook, sweepUserObjects } from "../src/services/books.js";
import { prisma } from "../src/db.js";
import { computeUsedBytes, MAX_COVER_BYTES, USER_QUOTA_BYTES } from "../src/services/limits.js";

const ALICE = "11111111-1111-4111-8111-111111111111";
const BOB = "22222222-2222-4222-8222-222222222222";
const ALICE_BOOK = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BOB_BOOK = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
const WEBP = new TextEncoder().encode("RIFF\u0010\u0000\u0000\u0000WEBPVP8 ");
const GIF = new TextEncoder().encode("GIF89a\u0001\u0000\u0001\u0000");

function makeBook(id: string, userId: string, extra: Partial<BookRow> = {}): BookRow {
  return {
    id,
    userId,
    title: "Middlemarch",
    author: "George Eliot",
    format: "epub",
    byteSize: 1000,
    totalPages: null,
    totalChars: 5000,
    storageKey: `users/${userId}/books/${id}.epub`,
    coverStorageKey: null,
    coverByteSize: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...extra,
  };
}

const book = (id: string) => db.books.find((b) => b.id === id) as BookRow | undefined;

const app = express();
app.use(express.json({ limit: "100kb" }));
app.use("/books", booksRouter);
app.use(errorHandler);
const server = app.listen(0, "127.0.0.1");
let base: string;

beforeAll(async () => {
  if (!server.listening) {
    await new Promise<void>((resolve) => {
      server.once("listening", () => resolve());
    });
  }
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.close();
});

beforeEach(() => {
  db.users = new Set([ALICE, BOB]);
  db.books = [makeBook(ALICE_BOOK, ALICE), makeBook(BOB_BOOK, BOB)];
  storage.objects.clear();
  storage.putObject.mockReset().mockImplementation(async (key: string, bytes: Uint8Array) => {
    storage.objects.set(key, bytes.byteLength);
  });
  storage.deleteObject.mockReset().mockImplementation(async (key: string) => {
    storage.objects.delete(key);
  });
});

function putCover(bookId: string, bytes: Uint8Array, user = ALICE, contentType = "image/jpeg") {
  return fetch(`${base}/books/${bookId}/cover`, {
    method: "PUT",
    headers: { "x-test-user": user, "Content-Type": contentType },
    body: bytes,
  });
}

function deleteCover(bookId: string, user = ALICE) {
  return fetch(`${base}/books/${bookId}/cover`, { method: "DELETE", headers: { "x-test-user": user } });
}

async function errorCode(response: Response): Promise<string | undefined> {
  return ((await response.json()) as { error?: { code?: string } }).error?.code;
}

describe("cover type sniffing (D112)", () => {
  it("accepts JPEG, PNG and WebP by magic bytes only", () => {
    expect(detectCoverImage(JPEG)).toEqual({ ext: "jpg", mime: "image/jpeg" });
    expect(detectCoverImage(PNG)).toEqual({ ext: "png", mime: "image/png" });
    expect(detectCoverImage(WEBP)).toEqual({ ext: "webp", mime: "image/webp" });
    expect(detectCoverImage(GIF)).toBeNull();
    expect(detectCoverImage(new TextEncoder().encode("<svg></svg>"))).toBeNull();
    expect(detectCoverImage(new Uint8Array([0xff, 0xd8]))).toBeNull();
  });

  it("counts cover bytes toward the quota", () => {
    expect(computeUsedBytes([{ byteSize: 100, coverByteSize: 20 }, { byteSize: 50 }], [], new Date())).toBe(170);
  });
});

describe("PUT /books/:id/cover", () => {
  it("stores a sniffed JPEG under a fresh random key and reports hasCover", async () => {
    const response = await putCover(ALICE_BOOK, JPEG);
    expect(response.status).toBe(200);
    const body = (await response.json()) as { book: Record<string, unknown> };
    expect(body.book).toMatchObject({ id: ALICE_BOOK, hasCover: true });
    expect(body.book).not.toHaveProperty("coverStorageKey");

    const saved = book(ALICE_BOOK)!;
    expect(saved.coverStorageKey).toMatch(
      new RegExp(`^users/${ALICE}/books/${ALICE_BOOK}/cover-[0-9a-f-]{36}\\.jpg$`),
    );
    expect(saved.coverByteSize).toBe(JPEG.byteLength);
    expect(storage.putObject).toHaveBeenCalledWith(saved.coverStorageKey, expect.any(Uint8Array), "image/jpeg", expect.stringContaining("immutable"));
  });

  it("ignores the client's content type and rejects non-images", async () => {
    const response = await putCover(ALICE_BOOK, new TextEncoder().encode("not an image at all"), ALICE, "image/png");
    expect(response.status).toBe(415);
    expect(await errorCode(response)).toBe("UNSUPPORTED_IMAGE");

    const gif = await putCover(ALICE_BOOK, GIF, ALICE, "image/gif");
    expect(gif.status).toBe(415);
    expect(storage.putObject).not.toHaveBeenCalled();
    expect(book(ALICE_BOOK)!.coverStorageKey).toBeNull();
  });

  it("uses the sniffed type even when the client claims another", async () => {
    const response = await putCover(ALICE_BOOK, PNG, ALICE, "image/jpeg");
    expect(response.status).toBe(200);
    expect(book(ALICE_BOOK)!.coverStorageKey).toMatch(/\.png$/);
  });

  it("rejects covers over 2 MB before storing anything", async () => {
    const big = new Uint8Array(MAX_COVER_BYTES + 1);
    big.set(JPEG);
    const response = await putCover(ALICE_BOOK, big);
    expect(response.status).toBe(413);
    expect(await errorCode(response)).toBe("COVER_TOO_LARGE");
    expect(storage.putObject).not.toHaveBeenCalled();
  });

  it("rejects an empty body", async () => {
    const response = await putCover(ALICE_BOOK, new Uint8Array(0));
    expect(response.status).toBe(400);
    expect(await errorCode(response)).toBe("COVER_MISSING");
  });

  it("refuses a cover that would go over the library quota", async () => {
    book(ALICE_BOOK)!.byteSize = USER_QUOTA_BYTES - 4;
    const response = await putCover(ALICE_BOOK, JPEG);
    expect(response.status).toBe(409);
    expect(await errorCode(response)).toBe("QUOTA_EXCEEDED");
    expect(storage.putObject).not.toHaveBeenCalled();
  });

  it("does not double-count the cover being replaced", async () => {
    const old = `users/${ALICE}/books/${ALICE_BOOK}/cover-old.jpg`;
    storage.objects.set(old, 8);
    Object.assign(book(ALICE_BOOK)!, {
      byteSize: USER_QUOTA_BYTES - JPEG.byteLength,
      coverStorageKey: old,
      coverByteSize: 8,
    });
    const response = await putCover(ALICE_BOOK, JPEG);
    expect(response.status).toBe(200);
  });

  it("replacing a cover deletes the previous object after the new key is saved", async () => {
    const old = `users/${ALICE}/books/${ALICE_BOOK}/cover-old.png`;
    storage.objects.set(old, 12);
    Object.assign(book(ALICE_BOOK)!, { coverStorageKey: old, coverByteSize: 12 });

    const response = await putCover(ALICE_BOOK, JPEG);
    expect(response.status).toBe(200);
    const next = book(ALICE_BOOK)!.coverStorageKey!;
    expect(next).not.toBe(old);
    expect(storage.deleteObject).toHaveBeenCalledWith(old);
    expect([...storage.objects.keys()]).toEqual([next]);
  });

  it("treats another user's book as not found (anti-IDOR)", async () => {
    const response = await putCover(BOB_BOOK, JPEG, ALICE);
    expect(response.status).toBe(404);
    expect(await errorCode(response)).toBe("BOOK_NOT_FOUND");
    expect(storage.putObject).not.toHaveBeenCalled();
    expect(book(BOB_BOOK)!.coverStorageKey).toBeNull();
  });

  it("deletes its own object when the book is deleted while uploading", async () => {
    storage.putObject.mockImplementationOnce(async (key: string, bytes: Uint8Array) => {
      storage.objects.set(key, bytes.byteLength);
      db.books = db.books.filter((b) => b.id !== ALICE_BOOK);
    });
    const response = await putCover(ALICE_BOOK, JPEG);
    expect(response.status).toBe(404);
    expect(storage.objects.size).toBe(0);
  });

  it("deletes its own object when the account is deleted while uploading", async () => {
    storage.putObject.mockImplementationOnce(async (key: string, bytes: Uint8Array) => {
      storage.objects.set(key, bytes.byteLength);
      db.users.delete(ALICE);
      db.books = db.books.filter((b) => b.userId !== ALICE);
    });
    const response = await putCover(ALICE_BOOK, JPEG);
    expect(response.status).toBe(404);
    expect(storage.objects.size).toBe(0);
  });
});

describe("DELETE /books/:id/cover", () => {
  it("removes the cover object and returns to the typographic cover", async () => {
    const old = `users/${ALICE}/books/${ALICE_BOOK}/cover-old.webp`;
    storage.objects.set(old, 20);
    Object.assign(book(ALICE_BOOK)!, { coverStorageKey: old, coverByteSize: 20 });

    const response = await deleteCover(ALICE_BOOK);
    expect(response.status).toBe(204);
    expect(book(ALICE_BOOK)).toMatchObject({ coverStorageKey: null, coverByteSize: 0 });
    expect(storage.deleteObject).toHaveBeenCalledWith(old);

    const again = await deleteCover(ALICE_BOOK);
    expect(again.status).toBe(204);
    expect(storage.deleteObject).toHaveBeenCalledTimes(1);
  });

  it("treats another user's book as not found (anti-IDOR)", async () => {
    const theirs = `users/${BOB}/books/${BOB_BOOK}/cover-x.jpg`;
    Object.assign(book(BOB_BOOK)!, { coverStorageKey: theirs, coverByteSize: 5 });
    const response = await deleteCover(BOB_BOOK, ALICE);
    expect(response.status).toBe(404);
    expect(book(BOB_BOOK)!.coverStorageKey).toBe(theirs);
    expect(storage.deleteObject).not.toHaveBeenCalled();
  });
});

describe("deleteBook vs. a concurrent cover save", () => {
  it("reads the keys under the user lock, so a cover committed meanwhile is deleted too", async () => {
    const committed = `users/${ALICE}/books/${ALICE_BOOK}/cover-k1.jpg`;
    storage.objects.set(book(ALICE_BOOK)!.storageKey, 1);
    // saveCover holds the lock first: its new key is committed by the time the lock is granted.
    vi.mocked(prisma.$queryRaw).mockImplementationOnce((async () => {
      storage.objects.set(committed, 1);
      book(ALICE_BOOK)!.coverStorageKey = committed;
      return [{ id: ALICE }];
    }) as never);
    vi.mocked(prisma.$transaction).mockClear();
    vi.mocked(prisma.$queryRaw).mockClear();
    vi.mocked(prisma.book.findFirst).mockClear();

    expect(await deleteBook(ALICE, ALICE_BOOK)).toEqual({ title: "Middlemarch", filesDeleted: true });
    expect(book(ALICE_BOOK)).toBeUndefined();
    expect(storage.objects.size).toBe(0);

    const order = (fn: unknown) => (fn as ReturnType<typeof vi.fn>).mock.invocationCallOrder[0]!;
    const [sql] = vi.mocked(prisma.$queryRaw).mock.calls[0]!;
    expect((sql as TemplateStringsArray).join("?")).toContain("FOR UPDATE");
    expect(order(prisma.$transaction)).toBeLessThan(order(prisma.$queryRaw));
    expect(order(prisma.$queryRaw)).toBeLessThan(order(prisma.book.findFirst));
  });
});

describe("account deletion sweep (orphan covers)", () => {
  it("deletes every object left under the deleted user's prefix, and nobody else's", async () => {
    storage.objects.set(`users/${ALICE}/books/${ALICE_BOOK}.epub`, 1);
    storage.objects.set(`users/${ALICE}/books/${ALICE_BOOK}/cover-late.jpg`, 1);
    storage.objects.set(`users/${BOB}/books/${BOB_BOOK}.epub`, 1);

    expect(await sweepUserObjects(ALICE)).toBe(2);
    expect([...storage.objects.keys()]).toEqual([`users/${BOB}/books/${BOB_BOOK}.epub`]);
  });

  it("refuses a malformed user id instead of widening the prefix", async () => {
    storage.objects.set(`users/${BOB}/books/${BOB_BOOK}.epub`, 1);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await sweepUserObjects("")).toBe(0);
    expect(storage.objects.size).toBe(1);
    warn.mockRestore();
  });
});
