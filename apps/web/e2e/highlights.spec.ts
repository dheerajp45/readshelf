import { expect, test } from "@playwright/test";
import type { BrowserContext, Page } from "@playwright/test";
import { APP_URL, mockReader } from "./reader-fixtures";

const user = {
  id: "highlights-test-user",
  name: "Highlights Reader",
  email: "highlights@example.com",
  emailVerified: true,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
};

type Item = ReturnType<typeof highlight>;

function highlight(n: number, extra: Record<string, unknown> = {}) {
  const [bookId, title] = n % 2 ? ["b-1", "Middlemarch"] : ["b-2", "The Timeless Way of Building"];
  return {
    id: `h-${n}`,
    bookId,
    position: { page: n } as unknown,
    textSnapshot: `Passage ${n}. A quiet room gives every thought a little space.`,
    color: ["yellow", "green", "blue", "pink"][n % 4]!,
    createdAt: new Date(Date.UTC(2026, 11, 26) - n * 60_000).toISOString(),
    favourite: false,
    kept: false,
    discarded: false,
    book: { id: bookId, title, author: "An Author", reviewFrequency: "normal" },
    notes: [] as Array<{ id: string; body: string }>,
    ...extra,
  };
}

const LONG = "The growing good of the world is partly dependent on unhistoric acts. ".repeat(14);

async function mockApp(context: BrowserContext, items: Array<Item>, reviewIds?: Array<string>) {
  const state = {
    items,
    reviewIds: reviewIds ?? items.slice(0, 5).map(({ id }) => id),
    pageSize: 50,
    failReview: false,
    failList: false,
    failMore: false,
    failActions: false,
    actions: [] as Array<string>,
  };
  await context.addCookies([
    { name: "better-auth.session_token", value: "test", url: APP_URL, httpOnly: true, sameSite: "Lax" },
  ]);
  await context.route(/\/api\//, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace("/api/v1", "");
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    const fail = () => json({ error: { code: "UNAVAILABLE", message: "Try again in a moment." } }, 400);

    if (path === "/api/auth/get-session") {
      return json({
        user,
        session: {
          id: "s",
          userId: user.id,
          expiresAt: "2099-01-01T00:00:00Z",
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
        },
      });
    }
    if (path === "/books") {
      return json({ books: [] });
    }
    if (path === "/activity/summary") {
      return json({
        timezone: "UTC",
        today: { date: "2026-12-27", seconds: 0 },
        week: { startDate: "2026-12-21", endDate: "2026-12-27", seconds: 0 },
        allTimeSeconds: 0,
        currentStreak: 0,
        longestStreak: 0,
        heatmap: { from: "2025-12-28", to: "2026-12-27", days: [] },
        trackingNote: null,
      });
    }
    if (path === "/activity/settings") {
      return json({ readingTimezone: "UTC", shareReadingActivity: false, showcaseEnabled: false });
    }
    if (path === "/review/today") {
      if (state.failReview) {
        return fail();
      }
      const cards = state.items.filter(
        (item) =>
          state.reviewIds.includes(item.id) &&
          !item.discarded &&
          item.book.reviewFrequency !== "never",
      );
      return json({
        date: "2026-12-27",
        hasHighlights: state.items.length > 0,
        pickedCount: state.reviewIds.length,
        cards,
      });
    }
    if (path === "/highlights/books") {
      const books = new Map<string, Record<string, unknown>>();
      for (const { book } of state.items) {
        const highlightCount = state.items.filter(({ bookId }) => bookId === book.id).length;
        books.set(book.id, { ...book, highlightCount });
      }
      return json({ books: [...books.values()] });
    }
    if (path === "/highlights") {
      const query = url.searchParams;
      if (state.failList || (state.failMore && query.has("cursor"))) {
        return fail();
      }
      const words = (query.get("q") ?? "").toLowerCase().split(" ").filter(Boolean);
      const found = state.items.filter((item) => {
        const text = [item.textSnapshot, ...item.notes.map(({ body }) => body)].join(" ").toLowerCase();
        return (
          words.every((word) => text.includes(word)) &&
          (!query.has("color") || item.color === query.get("color")) &&
          (!query.has("bookId") || item.bookId === query.get("bookId")) &&
          (!query.has("favourite") || item.favourite)
        );
      });
      const start = Number(query.get("cursor") ?? 0);
      const end = start + state.pageSize;
      return json({
        highlights: found.slice(start, end),
        nextCursor: end < found.length ? String(end) : null,
      });
    }
    const change = /^\/(highlights|books)\/([^/]+)\/(review|review-frequency)$/.exec(path);
    if (change) {
      const { action, frequency } = request.postDataJSON() as Record<string, string>;
      state.actions.push(`${change[2]} ${action ?? frequency}`);
      expect(request.headers()["idempotency-key"]).toBeTruthy();
      if (state.failActions) {
        return fail();
      }
      for (const item of state.items) {
        if (frequency && item.bookId === change[2]) {
          item.book = { ...item.book, reviewFrequency: frequency };
        }
        if (action && item.id === change[2]) {
          item.kept ||= action === "keep";
          item.discarded = action === "discard" || (action !== "restore" && item.discarded);
          item.favourite = action === "favourite" || (action !== "unfavourite" && item.favourite);
        }
      }
      return json({});
    }
    if (path === "/devices") {
      return json({ devices: [], device: { id: "d", label: "Test" } });
    }
    return json({ error: { code: "TEST_NOT_MOCKED", message: path } }, 404);
  });
  return state;
}

const today = (page: Page) => page.getByRole("region", { name: "Today's highlights" });

async function expectNoOverflow(page: Page) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
    .toBeLessThanOrEqual(1);
}

/** Every control on a phone is at least 44px high and wide. */
async function expectTouchSize(page: Page, scope: string) {
  const small = await page.locator(scope).evaluate((root) =>
    [...root.querySelectorAll<HTMLElement>("button, a, select")].flatMap((element) => {
      const { width, height } = element.getBoundingClientRect();
      const shown = element.getClientRects().length > 0;
      return shown && (height < 43.5 || width < 43.5)
        ? [{ name: element.textContent, width, height }]
        : [];
    }),
  );
  expect(small).toEqual([]);
}

for (const theme of ["light", "dark"] as const) {
  for (const width of [375, 1280]) {
    test(`Today's highlights and Highlights fit ${width}px, ${theme}`, async ({ page, context }, info) => {
      const note = { id: "n", body: "Compare this with the garden scene in chapter two." };
      await mockApp(context, [
        highlight(1, { notes: [note] }),
        highlight(2, { textSnapshot: LONG, favourite: true }),
        ...[3, 4, 5, 6].map((n) => highlight(n)),
      ]);
      await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/home");
      await page.addStyleTag({ content: "nextjs-portal { display: none }" });
      await expect(today(page).getByText(/^Passage 1\./)).toBeVisible({ timeout: 20_000 });
      await expect(today(page).getByText(note.body)).toBeVisible();
      await expectNoOverflow(page);
      await page.screenshot({ path: info.outputPath(`home-${width}-${theme}.png`), fullPage: true });

      await page.goto("/highlights");
      await page.addStyleTag({ content: "nextjs-portal { display: none }" });
      const rows = page.getByRole("list", { name: "Your highlights" });
      await expect(rows.getByRole("button", { name: "Copy" })).toHaveCount(6);
      await expect(page.getByText("6 highlights in 2 books, newest first")).toBeVisible();
      await expectNoOverflow(page);
      if (width === 375) {
        await expectTouchSize(page, "main");
        await expectTouchSize(page, 'nav[aria-label="Main"] >> visible=true');
      }
      await page.screenshot({ path: info.outputPath(`highlights-${width}-${theme}.png`), fullPage: true });
    });
  }
}

test("a full review: keep, favourite, discard with undo, done", async ({ page, context }, info) => {
  const state = await mockApp(context, [
    highlight(1),
    highlight(2, { textSnapshot: LONG }),
    highlight(3),
  ]);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/home");
  const review = today(page);
  const keep = review.getByRole("button", { name: "Keep" });
  await expect(review.getByRole("group", { name: "Highlight 1 of 3" })).toBeVisible({ timeout: 20_000 });
  await expectTouchSize(page, 'section[aria-labelledby="home-review-heading"]');
  await expect(review.getByRole("button", { name: "Show all" })).toHaveCount(0);

  const top = () => keep.evaluate((button) => button.getBoundingClientRect().top + window.scrollY);
  const before = await top();
  const star = review.getByRole("button", { name: "Favourite" });
  await star.click();
  await expect(star).toHaveAttribute("aria-pressed", "true");
  await keep.click();
  await expect(review.getByRole("group", { name: "Highlight 2 of 3" })).toBeVisible();
  // The buttons stay under the thumb, also when a much longer passage comes next
  expect(Math.abs((await top()) - before)).toBeLessThanOrEqual(1);
  await expect(star).toHaveAttribute("aria-pressed", "false");

  await review.getByRole("button", { name: "Show all" }).click();
  await expect(review.getByRole("button", { name: "Show less" })).toBeVisible();

  await review.getByRole("button", { name: "Discard" }).click();
  await expect(review.getByText(/^Passage 3\./)).toBeVisible();
  await expect(review.getByText("Discarded. It's still in your book.")).toBeVisible();
  expect(Math.abs((await top()) - before)).toBeLessThanOrEqual(1);
  await review.getByRole("button", { name: "Undo" }).click();
  await expect(review.getByRole("group", { name: "Highlight 2 of 3" })).toBeVisible();
  await expect(review.getByRole("group", { name: "Highlight 2 of 3" })).toBeFocused();

  await review.getByRole("button", { name: "Discard" }).click();
  await keep.press("Enter");
  await expect(review.getByText("That's today's review")).toBeVisible();
  // Focus isn't lost with the button
  await expect(review.getByRole("status")).toBeFocused();
  await expect
    .poll(() => state.actions)
    .toEqual(["h-1 favourite", "h-1 keep", "h-2 discard", "h-2 restore", "h-2 discard", "h-3 keep"]);
  await page.screenshot({ path: info.outputPath("done-375.png"), fullPage: true });

  // Another visit the same day remembers it
  await page.reload();
  await expect(review.getByText("That's today's review")).toBeVisible();
  await expect(review.getByRole("button", { name: "Undo" })).toHaveCount(0);
});

test("less and never from a book, on a phone and with the keyboard", async ({ page, context }, info) => {
  const state = await mockApp(context, [1, 2, 3, 4].map((n) => highlight(n)));
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/home");
  await page.addStyleTag({ content: "nextjs-portal { display: none }" });
  const review = today(page);
  const menu = review.getByRole("button", { name: "How often to show Middlemarch" });
  await menu.click({ timeout: 20_000 });
  const sheet = page.getByRole("dialog", { name: "Middlemarch" });
  await expect(sheet.getByRole("button", { name: "Show as usual" })).toHaveAttribute("aria-pressed", "true");
  await page.waitForTimeout(250);
  await page.screenshot({ path: info.outputPath("frequency-375.png") });
  await sheet.getByRole("button", { name: "Never from this book" }).click();
  await expect(review.getByText(/^Passage 2\./)).toBeVisible();
  await expect(review.getByText("This book won't come up here again.")).toBeVisible();
  await review.getByRole("button", { name: "Undo" }).click();
  await expect(review.getByText(/^Passage 1\./)).toBeVisible();

  await page.setViewportSize({ width: 1280, height: 800 });
  await menu.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitemradio", { name: "Show as usual" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitemradio", { name: "Less from this book" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(review.getByText("This book will come up less often.")).toBeVisible();
  await expect(review.getByText(/^Passage 1\./)).toBeVisible();
  await expect.poll(() => state.actions).toEqual(["b-1 never", "b-1 normal", "b-1 less"]);
});

test("a refused change puts the card back and says so", async ({ page, context }) => {
  const state = await mockApp(context, [highlight(1), highlight(2)]);
  state.failActions = true;
  await page.goto("/home");
  const review = today(page);
  await review.getByRole("button", { name: "Keep" }).click({ timeout: 20_000 });
  await expect(page.getByText("Try again in a moment.")).toBeVisible();
  await expect(review.getByRole("group", { name: "Highlight 1 of 2" })).toBeVisible();
});

test("review states: no highlights, nothing left to pick, error and try again", async ({ page, context }) => {
  const state = await mockApp(context, []);
  await page.goto("/home");
  const review = today(page);
  await expect(review.getByText(/Highlights you make while reading show up here/)).toBeVisible({
    timeout: 20_000,
  });
  state.items = [highlight(1, { discarded: true })];
  state.reviewIds = [];
  await page.reload();
  await expect(review.getByText("Nothing to review today")).toBeVisible();
  state.failReview = true;
  await page.reload();
  await expect(review.getByRole("alert")).toContainText("Couldn't load today's highlights.");
  state.failReview = false;
  state.items = [highlight(1)];
  state.reviewIds = ["h-1"];
  await review.getByRole("button", { name: "Try again" }).click();
  await expect(review.getByText(/^Passage 1\./)).toBeVisible();
});

test("Highlights: search, filters, favourite and copy", async ({ page, context }) => {
  const note = { id: "n", body: "About the garden" };
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const state = await mockApp(context, [highlight(1, { notes: [note] }), ...[2, 3, 4, 5].map((n) => highlight(n))]);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/highlights");
  const rows = page.getByRole("list", { name: "Your highlights" }).locator("> li");
  await expect(rows).toHaveCount(5, { timeout: 20_000 });
  await expect(rows.first().getByRole("link", { name: "Open in book" })).toHaveAttribute(
    "href",
    "/read/b-1?highlight=h-1",
  );

  const search = page.getByRole("searchbox", { name: "Search highlights and notes" });
  await search.fill("garden");
  await expect(rows).toHaveCount(1);
  await expect(page).toHaveURL(/\/highlights\?q=garden$/);
  await search.fill("nothing like this");
  await expect(page.getByRole("heading", { name: "No highlights match" })).toBeVisible();
  await page.getByRole("button", { name: "Clear search and filters" }).click();
  await expect(rows).toHaveCount(5);
  await expect(search).toHaveValue("");

  const blue = page.getByRole("button", { name: "Blue" });
  await blue.click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Passage 2.");
  await blue.click();
  await page.getByRole("combobox", { name: "Book" }).selectOption({ label: "Middlemarch (3)" });
  await expect(rows).toHaveCount(3);

  await rows.nth(1).getByRole("button", { name: "Favourite" }).click();
  await page.getByRole("button", { name: "Favourites" }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Passage 3.");
  // Taking the star away leaves the row in place, so a slip can be put right
  await rows.first().getByRole("button", { name: "Favourite" }).click();
  await expect.poll(() => state.actions).toEqual(["h-3 favourite", "h-3 unfavourite"]);
  await expect(rows).toHaveCount(1);

  await rows.first().getByRole("button", { name: "Copy" }).click();
  await expect(page.getByText("Copied")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(state.items[2]!.textSnapshot);
});

test("Highlights: load more keeps the reader's place and can be retried", async ({ page, context }) => {
  const state = await mockApp(context, Array.from({ length: 7 }, (_, n) => highlight(n + 1)));
  state.pageSize = 4;
  state.failMore = true;
  await page.goto("/highlights");
  const rows = page.getByRole("list", { name: "Your highlights" }).locator("> li");
  await expect(rows).toHaveCount(4, { timeout: 20_000 });
  await page.getByRole("button", { name: "Load more" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Couldn't load more highlights.");
  await expect(rows).toHaveCount(4);
  state.failMore = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(rows).toHaveCount(7);
  await expect(rows.nth(4)).toBeFocused();
  await expect(page.getByRole("button", { name: "Load more" })).toHaveCount(0);
});

test("Highlights: empty, error, and a book set to never can come back", async ({ page, context }) => {
  const state = await mockApp(context, []);
  await page.goto("/highlights");
  await expect(page.getByRole("heading", { name: "No highlights yet" })).toBeVisible({ timeout: 20_000 });
  state.failList = true;
  await page.reload();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Couldn't load your highlights.");
  state.failList = false;
  state.items = [highlight(1), highlight(2)];
  state.items[0]!.book.reviewFrequency = "never";
  await page.reload();
  await page.getByRole("combobox", { name: "Book" }).selectOption({ label: "Middlemarch (1)" });
  await expect(page.getByText("You chose never to see this book in Today's highlights.")).toBeVisible();
  await page.getByRole("button", { name: "Show as usual" }).click();
  await expect(page.getByText("You chose never to see this book in Today's highlights.")).toHaveCount(0);
  await expect.poll(() => state.actions).toEqual(["b-1 normal"]);
});

test("Open in book jumps to the passage in a PDF, once", async ({ page, context }) => {
  const state = await mockReader(context, "pdf");
  state.preferences = { pdf: { mode: "pages", fit: "page" } };
  state.highlights.push({
    id: "h-1",
    bookId: "reader-test",
    position: { page: 3 },
    textSnapshot: "Chapter 3",
    color: "yellow",
  });
  await page.goto("/read/reader-test?highlight=h-1");
  await expect(page.locator(".reader-footer-place")).toContainText("Page 3 / 3", { timeout: 20_000 });
  await expect(page).toHaveURL(/\/read\/reader-test$/);
});

test("Open in book jumps to the passage in an EPUB", async ({ page, context }) => {
  const state = await mockReader(context, "epub");
  state.highlights.push({
    id: "h-1",
    bookId: "reader-test",
    position: { cfi: "epubcfi(/6/4!/4/6,/1:0,/1:12)", spineIndex: 1 },
    textSnapshot: "Passage 2. B",
    color: "yellow",
  });
  await page.goto("/read/reader-test?highlight=h-1");
  await expect(page.locator(".reader-surface iframe").contentFrame().getByText("Beyond the open window").first())
    .toBeVisible({ timeout: 20_000 });
  await expect(page).toHaveURL(/\/read\/reader-test$/);
});

test("Open in book says so when the highlight is gone", async ({ page, context }) => {
  await mockReader(context, "pdf");
  await page.goto("/read/reader-test?highlight=missing");
  await expect(page.getByText("Couldn't find that highlight.", { exact: false })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(".reader-footer-place")).toContainText("Page 2 / 3");
});
