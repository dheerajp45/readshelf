/**
 * Database-backed checks for the daily review (D123) and the Highlights page (D125): real sessions
 * and routes. Runs only against an isolated TEST_DATABASE_URL, like hardening-integration.test.ts.
 */
import { createHmac } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Prisma, PrismaClient } from "../src/generated/prisma/client.js";
import type { DailyReview, ReviewCard } from "../src/services/daily-review.js";
import type * as DailyReviewService from "../src/services/daily-review.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const enabled = Boolean(testDatabaseUrl) && testDatabaseUrl !== process.env.DATABASE_URL;
const SECRET = "highlights-test-secret-with-at-least-32-characters";

type Reader = { userId: string; cookie: string };
type Answer = DailyReview & {
  error: { code: string };
  highlight: { id: string; favourite: boolean; discarded: boolean; kept: boolean };
  highlights: Array<ReviewCard>;
  nextCursor: string | null;
  book: { id: string; reviewFrequency: string };
  books: Array<{ id: string; title: string; highlightCount: number; reviewFrequency: string }>;
};

describe.skipIf(!enabled)("daily review and highlights against a real database", () => {
  let prisma: PrismaClient;
  let service: typeof DailyReviewService;
  let server: Server;
  let origin = "";
  let reader: Reader;
  const userIds: Array<string> = [];

  beforeAll(async () => {
    process.env.DATABASE_URL = testDatabaseUrl;
    process.env.BETTER_AUTH_SECRET = SECRET;
    ({ prisma } = await import("../src/db.js"));
    service = await import("../src/services/daily-review.js");
    const { createApp } = await import("../src/app.js");
    server = createApp().listen(0);
    await new Promise<void>((resolve) => {
      server.once("listening", () => resolve());
    });
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
  });

  // A new reader each time keeps the per-user rate limits out of the way
  beforeEach(async () => {
    reader = await createReader();
  });

  afterAll(async () => {
    await prisma?.user.deleteMany({ where: { id: { in: userIds } } });
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
    await prisma?.$disconnect();
  });

  async function createReader(): Promise<Reader> {
    const userId = crypto.randomUUID();
    const token = crypto.randomUUID();
    await prisma.user.create({
      data: {
        id: userId,
        name: "Reader",
        email: `highlights-${userId}@example.test`,
        readingTimezone: "Asia/Kolkata",
        sessions: { create: { token, expiresAt: new Date(Date.now() + 7 * 86_400_000) } },
      },
    });
    userIds.push(userId);
    const signature = createHmac("sha256", SECRET).update(token).digest("base64");
    return {
      userId,
      cookie: `better-auth.session_token=${encodeURIComponent(`${token}.${signature}`)}`,
    };
  }

  async function send(method: string, path: string, body?: unknown, as = reader, key = crypto.randomUUID()) {
    const response = await fetch(`${origin}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        cookie: as.cookie,
        ...(method === "GET" ? {} : { "Idempotency-Key": key }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, body: (await response.json()) as Answer };
  }
  const today = async (as = reader) => (await send("GET", "/review/today", undefined, as)).body;
  const act = (id: string, action: string, as = reader) =>
    send("POST", `/highlights/${id}/review`, { action }, as);
  const list = async (query = "", as = reader) =>
    (await send("GET", `/highlights${query}`, undefined, as)).body;

  function createBook(title = "Middlemarch", owner = reader) {
    return prisma.book.create({
      data: {
        userId: owner.userId,
        title,
        format: "pdf",
        storageKey: `test/${crypto.randomUUID()}`,
        byteSize: 1,
        mimeType: "application/pdf",
        rightsAcknowledgedAt: new Date(),
      },
    });
  }

  async function addHighlights(
    bookId: string,
    count: number,
    data: Partial<Prisma.HighlightCreateManyInput> = {},
    owner = reader,
  ) {
    const start = Date.now() - 1_000_000;
    const rows = Array.from({ length: count }, (_, n) => ({
      id: crypto.randomUUID(),
      userId: owner.userId,
      bookId,
      position: { page: n + 1 },
      textSnapshot: `Passage ${n + 1}`,
      createdAt: new Date(start + n * 1000),
      ...data,
    }));
    await prisma.highlight.createMany({ data: rows });
    return rows.map(({ id }) => id);
  }

  describe("today's review", () => {
    it("is empty without highlights, then starts with the first one", async () => {
      expect(await today()).toMatchObject({ hasHighlights: false, pickedCount: 0, cards: [] });
      const [id] = await addHighlights((await createBook()).id, 1);
      const review = await today();
      expect(review).toMatchObject({ hasHighlights: true, pickedCount: 1 });
      expect(review.cards[0]).toMatchObject({
        id,
        textSnapshot: "Passage 1",
        kept: false,
        favourite: false,
        book: { title: "Middlemarch" },
      });
    });

    it("picks the same five for simultaneous first visits, and counts them once", async () => {
      await addHighlights((await createBook()).id, 40);
      const answers = await Promise.all(Array.from({ length: 6 }, () => today()));
      const sets = answers.map(({ cards }) => cards.map(({ id }) => id).join());
      expect(answers[0]?.cards).toHaveLength(5);
      expect(new Set(sets).size).toBe(1);
      expect(await prisma.highlight.count({ where: { userId: reader.userId, reviewTimesShown: 1 } })).toBe(5);
      expect(await prisma.highlight.count({ where: { userId: reader.userId, reviewTimesShown: { gt: 1 } } })).toBe(0);
      // Highlights made later the same day wait for tomorrow
      await addHighlights((await createBook("Later")).id, 40);
      expect((await today()).cards.map(({ id }) => id).join()).toBe(sets[0]);
    });

    it("changes at midnight in the reader's timezone and avoids yesterday's cards", async () => {
      await addHighlights((await createBook()).id, 400);
      const at = (time: string) => service.getDailyReview(reader.userId, new Date(time));
      // 18:29 UTC is 23:59 in Kolkata; two minutes later it is the next day there
      const before = await at("2026-12-26T18:29:00Z");
      const after = await at("2026-12-26T18:31:00Z");
      expect([before.date, after.date]).toEqual(["2026-12-26", "2026-12-27"]);
      const old = new Set(before.cards.map(({ id }) => id));
      expect(after.cards.filter(({ id }) => old.has(id))).toHaveLength(0);
    });

    it("remembers kept cards, drops discarded ones, and can undo a discard", async () => {
      await addHighlights((await createBook()).id, 8);
      const [first, second] = (await today()).cards;
      expect((await act(first!.id, "keep")).body.highlight).toMatchObject({ kept: true });
      expect((await act(second!.id, "discard")).body.highlight).toMatchObject({ discarded: true });
      const later = await today();
      expect(later.pickedCount).toBe(5);
      expect(later.cards).toHaveLength(4);
      expect(later.cards.find(({ id }) => id === first!.id)?.kept).toBe(true);
      // Still in the book and in the list of all highlights
      expect((await list()).highlights.some(({ id }) => id === second!.id)).toBe(true);

      await act(second!.id, "restore");
      expect((await today()).cards.map(({ id }) => id)).toContain(second!.id);
    });

    it("never picks discarded or deleted highlights, or books set to never", async () => {
      const book = await createBook();
      const never = await createBook("Never");
      await addHighlights(book.id, 3, { reviewDiscarded: true });
      await addHighlights(book.id, 3, { deletedAt: new Date(), textSnapshot: "" });
      await addHighlights(never.id, 10);
      const change = await send("PUT", `/books/${never.id}/review-frequency`, { frequency: "never" });
      expect(change.body.book).toEqual({ id: never.id, reviewFrequency: "never" });
      expect(await today()).toMatchObject({ hasHighlights: true, pickedCount: 0, cards: [] });

      const [only] = await addHighlights(book.id, 1);
      expect((await today()).cards.map(({ id }) => id)).toEqual([only]);
    });

    it("takes a book's cards away today when it is set to never, and gives them back", async () => {
      const book = await createBook();
      await addHighlights(book.id, 5);
      expect((await today()).cards).toHaveLength(5);
      await send("PUT", `/books/${book.id}/review-frequency`, { frequency: "never" });
      expect(await today()).toMatchObject({ pickedCount: 5, cards: [] });
      await send("PUT", `/books/${book.id}/review-frequency`, { frequency: "normal" });
      expect((await today()).cards).toHaveLength(5);
    });

    it("hides a card deleted in the book, and never saves its text for retries", async () => {
      const [id] = await addHighlights((await createBook()).id, 1, { textSnapshot: "Private words" });
      await today();
      await act(id!, "favourite");
      await send("DELETE", `/highlights/${id}`);
      expect(await today()).toMatchObject({ pickedCount: 1, cards: [] });
      expect((await act(id!, "keep")).body.error.code).toBe("HIGHLIGHT_NOT_FOUND");
      const saved = await prisma.idempotencyRecord.findMany({ where: { userId: reader.userId } });
      expect(JSON.stringify(saved)).not.toContain("Private words");
    });

    it("doesn't count being shown as an edit", async () => {
      const [id] = await addHighlights((await createBook()).id, 1);
      const before = await prisma.highlight.findUniqueOrThrow({ where: { id } });
      await today();
      const after = await prisma.highlight.findUniqueOrThrow({ where: { id } });
      expect(after.reviewTimesShown).toBe(1);
      expect([after.updatedAt, after.syncVersion]).toEqual([before.updatedAt, before.syncVersion]);
    });
  });

  describe("all highlights", () => {
    it("pages through everything once, newest first, even with equal times", async () => {
      const book = await createBook();
      const createdAt = new Date("2026-12-20T10:00:00.123Z");
      const same = await addHighlights(book.id, 70, { createdAt });
      const newer = await addHighlights(book.id, 50);
      const first = await list();
      expect(first.highlights).toHaveLength(50);
      expect(first.highlights.map(({ id }) => id)).toEqual(newer.toReversed());
      const second = await list(`?cursor=${first.nextCursor}`);
      const third = await list(`?cursor=${second.nextCursor}`);
      expect([second.highlights.length, third.highlights.length]).toEqual([50, 20]);
      expect(third.nextCursor).toBeNull();
      const seen = [...second.highlights, ...third.highlights].map(({ id }) => id);
      expect(new Set(seen)).toEqual(new Set(same));
      expect((await send("GET", "/highlights?cursor=broken")).body.error.code).toBe("INVALID_CURSOR");
    });

    it("searches passages and notes, word by word, without wildcards", async () => {
      const book = await createBook();
      const [quiet] = await addHighlights(book.id, 1, { textSnapshot: "The Quiet\nroom at dusk" });
      const [sure] = await addHighlights(book.id, 1, { textSnapshot: "I am 100% sure" });
      const [noted] = await addHighlights(book.id, 1, { textSnapshot: "Something else" });
      const [erased] = await addHighlights(book.id, 1, { textSnapshot: "Unrelated" });
      const note = { userId: reader.userId, bookId: book.id };
      await prisma.note.createMany({
        data: [
          { ...note, highlightId: noted!, body: "Compare with the garden scene" },
          { ...note, highlightId: erased!, body: "garden", deletedAt: new Date() },
        ],
      });
      const found = async (q: string) =>
        (await list(`?q=${encodeURIComponent(q)}`)).highlights.map(({ id }) => id);
      expect(await found("quiet room")).toEqual([quiet]);
      expect(await found("GARDEN")).toEqual([noted]);
      expect(await found("something garden")).toEqual([noted]);
      expect(await found("100%")).toEqual([sure]);
      expect(await found("%")).toEqual([sure]);
      expect(await found("_")).toEqual([]);
      expect(await found("nothing like it")).toEqual([]);
      const [row] = (await list("?q=garden")).highlights;
      expect(row?.notes).toEqual([{ id: expect.any(String), body: "Compare with the garden scene" }]);
    });

    it("filters by colour, book and favourite, together", async () => {
      const one = await createBook("One");
      const two = await createBook("Two");
      const [blue] = await addHighlights(one.id, 1, { color: "blue" });
      const [star] = await addHighlights(one.id, 1, { color: "pink" });
      const [other] = await addHighlights(two.id, 1, { color: "blue" });
      await act(star!, "favourite");
      const ids = async (query: string) =>
        new Set((await list(query)).highlights.map(({ id }) => id));
      expect(await ids("?color=blue")).toEqual(new Set([blue, other]));
      expect(await ids(`?bookId=${one.id}`)).toEqual(new Set([blue, star]));
      expect(await ids("?favourite=true")).toEqual(new Set([star]));
      expect(await ids(`?color=blue&bookId=${two.id}`)).toEqual(new Set([other]));
      await act(star!, "unfavourite");
      expect(await ids("?favourite=true")).toEqual(new Set());
      expect((await send("GET", "/highlights?color=red")).status).toBe(400);
      expect((await send("GET", "/highlights?bookId=nope")).status).toBe(400);
    });

    it("lists only books that have highlights, with their counts", async () => {
      const zebra = await createBook("Zebra");
      const apple = await createBook("Apple");
      await createBook("No highlights");
      await addHighlights(zebra.id, 2);
      await addHighlights(zebra.id, 1, { deletedAt: new Date() });
      await addHighlights(apple.id, 1);
      const { body } = await send("GET", "/highlights/books");
      expect(body.books).toEqual([
        { id: apple.id, title: "Apple", highlightCount: 1, reviewFrequency: "normal" },
        { id: zebra.id, title: "Zebra", highlightCount: 2, reviewFrequency: "normal" },
      ]);
    });
  });

  describe("access", () => {
    it("never shows or changes another reader's highlights or books", async () => {
      const book = await createBook("Mine");
      const [id] = await addHighlights(book.id, 1);
      const stranger = await createReader();
      expect((await list("", stranger)).highlights).toEqual([]);
      expect((await list(`?bookId=${book.id}`, stranger)).highlights).toEqual([]);
      expect((await send("GET", "/highlights/books", undefined, stranger)).body.books).toEqual([]);
      expect((await today(stranger)).hasHighlights).toBe(false);
      for (const action of ["keep", "discard", "restore", "favourite", "unfavourite"]) {
        expect((await act(id!, action, stranger)).status).toBe(404);
      }
      const frequency = await send(
        "PUT",
        `/books/${book.id}/review-frequency`,
        { frequency: "never" },
        stranger,
      );
      expect(frequency.body.error.code).toBe("BOOK_NOT_FOUND");
      const row = await prisma.highlight.findUniqueOrThrow({ where: { id }, include: { book: true } });
      expect(row).toMatchObject({ favourite: false, reviewDiscarded: false, reviewKept: false });
      expect(row.book.reviewFrequency).toBe("normal");
    });

    it("needs a session, a known id, a valid action and an idempotency key", async () => {
      const nobody = { userId: "", cookie: "" };
      for (const path of ["/review/today", "/highlights", "/highlights/books"]) {
        expect((await send("GET", path, undefined, nobody)).status).toBe(401);
      }
      expect((await act("not-an-id", "keep")).status).toBe(404);
      expect((await act(crypto.randomUUID(), "keep")).status).toBe(404);
      const book = await createBook();
      const [id] = await addHighlights(book.id, 1);
      expect((await act(id!, "delete")).status).toBe(400);
      expect((await send("PUT", `/books/${book.id}/review-frequency`, { frequency: "often" })).status).toBe(400);
      const keyless = await fetch(`${origin}/highlights/${id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: reader.cookie },
        body: JSON.stringify({ action: "keep" }),
      });
      expect(keyless.status).toBe(400);
    });

    it("answers a repeated request from the saved copy", async () => {
      const [id] = await addHighlights((await createBook()).id, 1);
      const key = crypto.randomUUID();
      const path = `/highlights/${id}/review`;
      const first = await send("POST", path, { action: "favourite" }, reader, key);
      await act(id!, "unfavourite");
      expect(await send("POST", path, { action: "favourite" }, reader, key)).toEqual(first);
      expect((await prisma.highlight.findUniqueOrThrow({ where: { id } })).favourite).toBe(false);
    });
  });
});
