import { expect, test } from "@playwright/test";
import type { BrowserContext, Page } from "@playwright/test";
import type { Book } from "../src/lib/api";
import { APP_URL, mockReader } from "./reader-fixtures";

// Paper / outside-the-app reading log (D007, D021, D091, D109). Only the API boundary is mocked.

// Browser and account timezones differ on purpose: the date must follow the account (D109).
test.use({ timezoneId: "America/Los_Angeles" });
const ACCOUNT_TZ = "Pacific/Kiritimati";

const PAGE = /^Page you reached$/;

const todayIn = (timeZone: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(),
  );
const daysBefore = (date: string, days: number) => {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d - days)).toISOString().slice(0, 10);
};

type OfflineLogBody = {
  page?: number;
  percent?: number;
  paperPage?: number;
  paperPages?: number;
  minutes: number | null;
  note: string | null;
  date: string;
  moveCurrentBack: boolean;
};

const user = {
  id: "log-test-user",
  name: "Test Reader",
  email: "reader@example.com",
  emailVerified: true,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
};

function libraryBooks(): Array<Book> {
  return [
    {
      id: "book-pdf",
      title: "The Timeless Way of Building",
      author: "Christopher Alexander",
      format: "pdf",
      byteSize: 8_000_000,
      totalPages: 200,
      totalChars: null,
      percentComplete: 50,
      currentPosition: { page: 100 },
      progressUpdatedAt: "2026-12-09T12:00:00Z",
      createdAt: "2026-12-01T00:00:00Z",
      updatedAt: "2026-12-10T00:00:00Z",
    },
    {
      id: "book-epub",
      title: "Invisible Cities",
      author: "Italo Calvino",
      format: "epub",
      byteSize: 2_000_000,
      totalPages: null,
      totalChars: 1000,
      percentComplete: 60,
      currentPosition: { spineIndex: 1, charOffset: 0, cfi: "epubcfi(/6/4!/4/2)" },
      progressUpdatedAt: "2026-12-08T12:00:00Z",
      createdAt: "2026-12-01T00:00:00Z",
      updatedAt: "2026-12-10T00:00:00Z",
    },
  ];
}
const SPINE = [500, 500];

async function mockActivitySettings(context: BrowserContext) {
  await context.route(/\/api\/v1\/activity\/settings$/, (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ readingTimezone: ACCOUNT_TZ, shareReadingActivity: false, showcaseEnabled: false }),
    }),
  );
}

async function mockLibrary(context: BrowserContext) {
  await context.addCookies([
    {
      name: "better-auth.session_token",
      value: "log-test-session",
      url: `${APP_URL}/`,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  const state = {
    books: libraryBooks(),
    logs: [] as Array<{ id: string; body: OfflineLogBody }>,
    past: [] as Array<Record<string, unknown> & { id: string }>,
    patches: [] as Array<unknown>,
    bookFetches: 0,
  };
  await context.route(/\/api\//, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const respond = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (path === "/api/auth/get-session") {
      return respond({
        user,
        session: {
          id: "log-test-session",
          userId: user.id,
          expiresAt: "2099-01-01T00:00:00Z",
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
        },
      });
    }
    if (path === "/api/v1/me") {
      return respond({
        user,
        library: {
          bookCount: state.books.length,
          usedBytes: 10_000_000,
          quotaBytes: 250_000_000,
          maxFileBytes: 50_000_000,
          uploadsEnabled: true,
        },
      });
    }
    if (path === "/api/v1/books") {
      state.bookFetches++;
      return respond({ books: state.books });
    }
    const past = /^\/api\/v1\/books\/([^/]+)\/offline-logs(?:\/([^/]+))?$/.exec(path);
    if (past) {
      const book = state.books.find((b) => b.id === past[1])!;
      if (request.method() === "DELETE") {
        state.past = state.past.filter((log) => log.id !== past[2]);
        return respond({ progress: null });
      }
      if (request.method() === "PATCH") {
        const body = request.postDataJSON() as Record<string, unknown>;
        state.patches.push(body);
        state.past = state.past.map((log) => (log.id === past[2] ? { ...log, ...body } : log));
        return respond({
          progress: {
            currentPosition: book.currentPosition,
            furthestPosition: book.currentPosition,
            percentComplete: book.percentComplete,
            updatedAt: book.progressUpdatedAt,
          },
        });
      }
      return respond({ paperPages: book.paperPages ?? null, logs: state.past });
    }
    const offline = /^\/api\/v1\/books\/([^/]+)\/offline-log$/.exec(path);
    if (offline && request.method() === "POST") {
      const id = offline[1]!;
      const body = request.postDataJSON() as OfflineLogBody;
      state.logs.push({ id, body });
      const book = state.books.find((b) => b.id === id)!;
      const current = book.currentPosition as { page?: number; spineIndex?: number; charOffset?: number };
      if (body.paperPage) {
        body.percent = undefined;
        book.paperPages = body.paperPages;
      }
      const sent = body.percent ?? (body.paperPage ? (body.paperPage / body.paperPages!) * 100 : 0);
      let logged: Record<string, number>;
      let behind: boolean;
      let loggedPercent: number;
      if (book.format === "pdf") {
        logged = { page: body.page! };
        behind = body.page! < current.page!;
        loggedPercent = (body.page! / book.totalPages!) * 100;
      } else {
        const chars = Math.round((sent / 100) * 1000);
        logged = chars >= 500 ? { spineIndex: 1, charOffset: chars - 500 } : { spineIndex: 0, charOffset: chars };
        behind = sent < 50;
        loggedPercent = sent;
      }
      const moved = !behind || body.moveCurrentBack;
      book.currentPosition = moved ? logged : book.currentPosition;
      book.percentComplete = Math.max(book.percentComplete ?? 0, loggedPercent);
      book.progressUpdatedAt = new Date().toISOString();
      return respond(
        {
          offlineLog: { id: `log-${state.logs.length}` },
          progress: {
            currentPosition: book.currentPosition,
            furthestPosition: logged,
            percentComplete: book.percentComplete,
            updatedAt: book.progressUpdatedAt,
          },
          behind,
          movedCurrent: moved,
        },
        201,
      );
    }
    if (path === "/api/v1/books/book-epub") {
      const { currentPosition: _p, progressUpdatedAt: _u, percentComplete: _c, ...meta } = state.books[1]!;
      return respond({ book: { ...meta, spineCharCounts: SPINE } });
    }
    if (path === "/api/v1/activity/settings") {
      return respond({ readingTimezone: ACCOUNT_TZ, shareReadingActivity: false, showcaseEnabled: false });
    }
    return respond({ error: { code: "TEST_NOT_MOCKED", message: path } }, 404);
  });
  return state;
}

function logDialog(page: Page) {
  return page.getByRole("dialog", { name: "Log reading" });
}

test("Library desktop menu logs paper reading and refreshes the shelf", async ({ page, context }) => {
  const state = await mockLibrary(context);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/library");
  const card = page.getByRole("list", { name: "Books" }).locator(":scope > li").filter({
    hasText: "The Timeless Way of Building",
  });
  await expect(card).toContainText("50%");

  await page.getByRole("button", { name: "Options for The Timeless Way of Building" }).click();
  await page.getByRole("menuitem", { name: "Log reading" }).click();
  const dialog = logDialog(page);
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Where did you stop?");
  // Starts from the saved place, and today in the account timezone (not the browser's)
  await expect(dialog.getByLabel(PAGE)).toHaveValue("100");
  const today = todayIn(ACCOUNT_TZ);
  await expect(dialog.getByRole("button", { name: "Today" })).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: "Pick a day" }).click();
  await expect(dialog.getByLabel("Date read")).toHaveValue(today);
  await expect(dialog.getByLabel("Date read")).toHaveAttribute("max", today);

  // Behind the current page → the unticked move-back choice appears (D091)
  await dialog.getByLabel(PAGE).fill("40");
  await expect(dialog.getByRole("checkbox")).not.toBeChecked();
  await expect(dialog).toContainText("Also move my reading position back to page 40");
  // Ahead → no choice needed
  await dialog.getByLabel(PAGE).fill("150");
  await expect(dialog.getByRole("checkbox")).toHaveCount(0);

  const yesterday = daysBefore(today, 1);
  await dialog.getByRole("button", { name: "Yesterday" }).click();
  await dialog.getByRole("button", { name: "Other" }).click();
  await dialog.getByLabel("Minutes read").fill("25");
  await dialog.getByRole("button", { name: "Add note" }).click();
  await dialog.getByLabel("Note", { exact: true }).fill("Train ride");
  const fetchesBefore = state.bookFetches;
  await dialog.getByRole("button", { name: "Save log" }).click();

  await expect(dialog).toBeHidden();
  expect(state.logs).toEqual([
    {
      id: "book-pdf",
      body: { page: 150, minutes: 25, note: "Train ride", date: yesterday, moveCurrentBack: false },
    },
  ]);
  await expect(page.getByText("Logged 25 min of reading. Your place is now page 150.")).toBeVisible();
  await expect(card).toContainText("75%");
  await expect.poll(() => state.bookFetches).toBeGreaterThan(fetchesBefore);

  // Reopening starts from the new saved place
  await page.getByRole("button", { name: "Options for The Timeless Way of Building" }).click();
  await page.getByRole("menuitem", { name: "Log reading" }).click();
  await expect(logDialog(page).getByLabel(PAGE)).toHaveValue("150");
  await expect(logDialog(page).getByRole("button", { name: "Other" })).toHaveAttribute("aria-pressed", "false");
});

for (const theme of ["light", "dark"] as const) {
  test(`Library mobile sheet logs EPUB % and can move back (${theme})`, async ({ page, context }) => {
    const state = await mockLibrary(context);
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto("/library");

    await page.getByRole("button", { name: "Options for Invisible Cities" }).click();
    await page.getByRole("button", { name: "Log reading", exact: true }).click();
    const dialog = logDialog(page);
    await expect(dialog).toBeVisible();
    // The sheet is gone and the dialog stays open and usable
    await expect(page.getByRole("dialog", { name: "Invisible Cities" })).toHaveCount(0);
    const box = await dialog.boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= 375).toBe(true);

    // First EPUB log asks for the paper copy's page count once; percent stays available
    await expect(dialog).toContainText("How many pages does your paper copy have?");
    await dialog.getByRole("button", { name: "I don't know, use percent" }).click();
    const percent = dialog.getByLabel("Percent you reached", { exact: true });
    await expect(percent).toHaveValue("50");
    await percent.fill("30");
    await expect(dialog).toContainText("Also move my reading position back to 30%");
    await dialog.getByRole("checkbox").check();
    await dialog.getByRole("button", { name: "Save log" }).click();

    await expect(dialog).toBeHidden();
    expect(state.logs).toEqual([
      {
        id: "book-epub",
        body: { percent: 30, minutes: null, note: null, date: todayIn(ACCOUNT_TZ), moveCurrentBack: true },
      },
    ]);
    await expect(page.getByText("Reading logged. Your place is now 30%.")).toBeVisible();
    // Furthest stays max-only: the shelf keeps 60%
    await expect(
      page.getByRole("list", { name: "Books" }).locator(":scope > li").filter({ hasText: "Invisible Cities" }),
    ).toContainText("60%");
  });
}

async function mockReaderLog(context: BrowserContext, format: "pdf" | "epub") {
  const state = await mockReader(context, format);
  const logs: Array<OfflineLogBody> = [];
  await mockActivitySettings(context);
  await context.route(/\/api\/v1\/books\/reader-test\/offline-log$/, (route) => {
    const body = route.request().postDataJSON() as OfflineLogBody;
    logs.push(body);
    const current = state.progress.currentPosition as { page: number };
    const behind = body.page! < current.page;
    const moved = !behind || body.moveCurrentBack;
    if (moved) {
      state.progress.currentPosition = { page: body.page! };
    }
    if (body.page! > (state.progress.furthestPosition as { page: number }).page) {
      state.progress.furthestPosition = { page: body.page! };
      state.progress.percentComplete = (body.page! / 3) * 100;
    }
    return route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ offlineLog: { id: "log-1" }, progress: state.progress, behind, movedCurrent: moved }),
    });
  });
  return { state, logs };
}

test("Reader desktop menu logs paper reading and moves to the logged page", async ({ page, context }) => {
  const { state, logs } = await mockReaderLog(context, "pdf");
  state.preferences = { pdf: { mode: "pages", fit: "page" } };
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/read/reader-test");
  await expect(page.locator('.pdf-page[data-page="2"] canvas')).toHaveCount(1, { timeout: 20_000 });

  await page.getByRole("button", { name: "More reading actions" }).click();
  await page.getByRole("menuitem", { name: "Log reading" }).click();
  const dialog = logDialog(page);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel(PAGE)).toHaveValue("2");
  await dialog.getByLabel(PAGE).fill("3");
  await dialog.getByRole("button", { name: "Other" }).click();
  await dialog.getByLabel("Minutes read").fill("10");
  await dialog.getByRole("button", { name: "Save log" }).click();

  await expect(dialog).toBeHidden();
  expect(logs).toEqual([
    { page: 3, minutes: 10, note: null, date: todayIn(ACCOUNT_TZ), moveCurrentBack: false },
  ]);
  await expect(page.locator(".reader-footer-place")).toContainText("Page 3 / 3");
  await expect(page.getByText("Logged 10 min of reading. Your place is now page 3.")).toBeVisible();
  // The reader must not auto-save the old page over the logged place
  await page.waitForTimeout(3500);
  expect(state.progress.currentPosition).toEqual({ page: 3 });
});

test("Reader mobile tools log a page behind without moving back", async ({ page, context }) => {
  const { state, logs } = await mockReaderLog(context, "pdf");
  state.preferences = { pdf: { mode: "pages", fit: "page" } };
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/read/reader-test");
  await expect(page.locator('.pdf-page[data-page="2"] canvas')).toHaveCount(1, { timeout: 20_000 });
  // The Next dev badge covers the bottom row of the tools sheet in CI.
  await page.addStyleTag({ content: "nextjs-portal { display: none }" });

  await page.getByRole("button", { name: "Open reader tools" }).click();
  await page.getByRole("button", { name: "Log reading" }).click();
  const dialog = logDialog(page);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel(PAGE)).toHaveValue("2");
  await dialog.getByLabel(PAGE).fill("1");
  await expect(dialog).toContainText("Also move my reading position back to page 1");
  await expect(dialog.getByRole("checkbox")).not.toBeChecked();
  await dialog.getByRole("button", { name: "Other" }).click();
  await dialog.getByLabel("Minutes read").fill("15");
  await dialog.getByRole("button", { name: "Save log" }).click();

  await expect(dialog).toBeHidden();
  expect(logs).toEqual([
    { page: 1, minutes: 15, note: null, date: todayIn(ACCOUNT_TZ), moveCurrentBack: false },
  ]);
  await expect(page.getByText("Logged 15 min of reading. Your place stays where it was.")).toBeVisible();
  await expect(page.locator(".reader-footer-place")).toContainText("Page 2 / 3");
  expect(state.progress.currentPosition).toEqual({ page: 2 });
});

// Saved p1, on screen p3, paper log p2 with the box unticked: the place must end at p3 (D091).
for (const scenario of ["inside the auto-save debounce", "after a failed auto-save", "when the flush fails too"] as const) {
  test(`Reader paper log never moves the live place back ${scenario}`, async ({ page, context }) => {
    const { state, logs } = await mockReaderLog(context, "pdf");
    state.preferences = { pdf: { mode: "pages", fit: "page" } };
    state.progress.currentPosition = { page: 1 };
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/read/reader-test");
    await expect(page.locator('.pdf-page[data-page="1"] canvas')).toHaveCount(1, { timeout: 20_000 });
    const place = page.locator(".reader-footer-place");

    state.failProgress = scenario !== "inside the auto-save debounce";
    const next = page.getByRole("button", { name: "Next page", exact: true });
    await next.click();
    await expect(place).toContainText("Page 2 / 3");
    await next.click();
    await expect(place).toContainText("Page 3 / 3");
    if (scenario !== "inside the auto-save debounce") {
      await expect.poll(() => state.writes.some((w) => "page" in w.position && w.position.page === 3)).toBe(true);
      expect(state.progress.currentPosition).toEqual({ page: 1 });
    }

    await page.getByRole("button", { name: "More reading actions" }).click();
    await page.getByRole("menuitem", { name: "Log reading" }).click();
    const dialog = logDialog(page);
    await dialog.getByLabel(PAGE).fill("2");
    await expect(dialog.getByRole("checkbox")).not.toBeChecked();
    if (scenario === "after a failed auto-save") {
      state.failProgress = false;
    }
    await dialog.getByRole("button", { name: "Save log" }).click();

    await expect(dialog).toBeHidden();
    expect(logs.map((l) => [l.page, l.moveCurrentBack])).toEqual([[2, false]]);
    await expect(place).toContainText("Page 3 / 3");
    // Back online: whatever is still pending moves the saved place forward again
    state.failProgress = false;
    await expect.poll(() => state.progress.currentPosition, { timeout: 10_000 }).toEqual({ page: 3 });
    await page.waitForTimeout(3500);
    expect(state.progress.currentPosition).toEqual({ page: 3 });
    await expect(place).toContainText("Page 3 / 3");
  });
}

const SHELF = (page: Page, title: string) =>
  page.getByRole("list", { name: "Books" }).locator(":scope > li").filter({ hasText: title });

test("EPUB logs use the paper copy's page numbers and remember the count", async ({ page, context }) => {
  const state = await mockLibrary(context);
  await page.goto("/library");
  await page.getByRole("button", { name: "Log reading for Invisible Cities" }).click();
  const dialog = logDialog(page);
  await dialog.getByLabel("Pages in your paper copy").fill("300");
  await dialog.getByRole("button", { name: "Continue" }).click();
  // Saved place is 50% of the book
  await expect(dialog.getByLabel(PAGE)).toHaveValue("150");
  await dialog.getByLabel(PAGE).fill("301");
  await expect(dialog).toContainText("Choose a number from 1 to 300.");
  await expect(dialog.getByRole("button", { name: "Save log" })).toBeDisabled();
  await dialog.getByRole("slider").fill("240");
  await expect(dialog.getByLabel(PAGE)).toHaveValue("240");
  await dialog.getByRole("button", { name: "30 min" }).click();
  await dialog.getByRole("button", { name: "Save log" }).click();
  await expect(dialog).toBeHidden();
  expect(state.logs[0]!.body).toMatchObject({ paperPage: 240, paperPages: 300, minutes: 30 });
  await expect(page.getByText("Logged 30 min of reading. Your place is now page 240.")).toBeVisible();

  // The count is remembered, and Finished jumps to the last page
  await page.getByRole("button", { name: "Log reading for Invisible Cities" }).click();
  await expect(logDialog(page).getByLabel(PAGE)).toHaveValue("240");
  await logDialog(page).getByRole("button", { name: "Finished the book" }).click();
  await logDialog(page).getByRole("button", { name: "Save log" }).click();
  await expect(SHELF(page, "Invisible Cities")).toContainText("Finished");
});

test("Past logs can be edited and deleted", async ({ page, context }) => {
  const state = await mockLibrary(context);
  const today = todayIn(ACCOUNT_TZ);
  state.past = [
    { id: "log-a", date: today, minutes: 30, note: "On the bus", page: 100, paperPage: null, percent: 50 },
    { id: "log-b", date: daysBefore(today, 1), minutes: null, note: null, page: 80, paperPage: null, percent: 40 },
  ];
  await page.goto("/library");
  await page.getByRole("button", { name: "Log reading for The Timeless Way of Building" }).click();
  await page.getByRole("button", { name: "Past logs (2)" }).click();
  const past = page.getByRole("dialog", { name: "Past logs" });
  await expect(past).toContainText("On the bus");

  await past.getByRole("button", { name: "Edit Page 100, Today, 30 min" }).click();
  const edit = page.getByRole("dialog", { name: "Edit log" });
  await expect(edit.getByLabel(PAGE)).toHaveValue("100");
  await edit.getByLabel(PAGE).fill("90");
  await edit.getByRole("button", { name: "45 min" }).click();
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(past).toContainText("Page 90");
  expect(state.patches).toEqual([{ page: 90, minutes: 45, note: "On the bus", date: today }]);

  await past.getByRole("button", { name: "Delete Page 80, Yesterday" }).click();
  await past.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(past).not.toContainText("Page 80");
  expect(state.past.map((log) => log.id)).toEqual(["log-a"]);
});

test("Home starts an offline timer that survives a reload and logs its minutes", async ({ page, context }) => {
  const state = await mockLibrary(context);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/home");
  await page.getByRole("button", { name: "Start offline reading" }).click();
  const picker = page.getByRole("dialog", { name: "Start offline reading" });
  await expect(picker.getByRole("button", { name: "Start timer" })).toBeDisabled();
  await expect(picker.getByRole("button", { name: "Upload a new book" })).toBeEnabled();
  await picker.getByRole("button", { name: /The Timeless Way of Building/ }).click();
  await picker.getByRole("button", { name: "Start timer" }).click();

  const bar = page.getByRole("region", { name: "Offline reading timer" });
  await expect(bar).toContainText("The Timeless Way of Building");
  await expect(page.getByRole("button", { name: "Start offline reading" })).toHaveCount(0);
  // Pretend it started 32 minutes ago, then reload on another page
  await page.evaluate(() => {
    const timer = JSON.parse(localStorage.getItem("readshelf:offline-timer")!) as { startedAt: number };
    localStorage.setItem(
      "readshelf:offline-timer",
      JSON.stringify({ ...timer, startedAt: Date.now() - 32 * 60_000 }),
    );
  });
  await page.goto("/library");
  // The Next.js dev badge sits over the dialog's corner in development only
  await page.addStyleTag({ content: "nextjs-portal { display: none }" });
  await expect(bar).toContainText("32:0");
  const box = (await bar.boundingBox())!;
  const dock = (await page.getByRole("navigation", { name: "Main" }).last().boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(dock.y);

  await bar.getByRole("button", { name: "Stop" }).click();
  const dialog = logDialog(page);
  await expect(dialog.getByLabel("Minutes read")).toHaveValue("32");
  await dialog.getByRole("button", { name: "Keep reading" }).click();
  await expect(bar).toBeVisible();
  await bar.getByRole("button", { name: "Stop" }).click();
  await dialog.getByLabel(PAGE).fill("120");
  await dialog.getByRole("button", { name: "Save log" }).click();
  await expect(bar).toHaveCount(0);
  expect(state.logs[0]!.body).toMatchObject({ page: 120, minutes: 32 });
});

test("The chooser logs a finished session and opens upload", async ({ page, context }) => {
  await mockLibrary(context);
  await page.goto("/home");
  await page.getByRole("button", { name: "Start offline reading" }).click();
  const picker = page.getByRole("dialog", { name: "Start offline reading" });
  await picker.getByRole("button", { name: /The Timeless Way of Building/ }).click();
  await picker.getByRole("button", { name: "I already read, log it" }).click();
  await expect(logDialog(page).getByLabel(PAGE)).toHaveValue("100");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Start offline reading" }).click();
  await picker.getByRole("button", { name: "Upload a new book" }).click();
  await expect(page.getByRole("dialog", { name: /Upload/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(picker).toBeVisible();
});

test("A long title never pushes Save log out of reach at 320px with 200% text", async ({
  page,
  context,
}) => {
  const { state } = await mockReaderLog(context, "pdf");
  state.preferences = { pdf: { mode: "pages", fit: "page" } };
  await context.route("**/api/v1/books/reader-test", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        book: {
          id: "reader-test",
          title: `${"An unusually long title about reading ".repeat(5)}${"unbroken".repeat(20)}`,
          author: "Test",
          format: "pdf",
          totalPages: 3,
          totalChars: null,
          byteSize: 1000,
        },
      }),
    }),
  );
  await page.setViewportSize({ width: 320, height: 600 });
  await page.goto("/read/reader-test");
  await expect(page.locator('.pdf-page[data-page="2"] canvas')).toHaveCount(1, { timeout: 30_000 });
  // The Next dev badge covers the bottom row of the tools sheet in CI.
  await page.addStyleTag({ content: "nextjs-portal { display: none }" });
  await page.getByRole("button", { name: "Open reader tools" }).click();
  await page.getByRole("button", { name: "Log reading" }).click();
  const dialog = logDialog(page);
  await expect(dialog).toBeVisible();
  await dialog.evaluate((root) => {
    const elements = [...root.querySelectorAll<HTMLElement>("*")];
    const sizes = elements.map((element) => Number.parseFloat(getComputedStyle(element).fontSize));
    elements.forEach((element, index) => {
      element.style.fontSize = `${sizes[index]! * 2}px`;
    });
  });
  const box = (await dialog.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  expect(await dialog.evaluate((root) => root.scrollWidth <= root.clientWidth)).toBe(true);
  for (const button of await dialog.getByRole("button").all()) {
    await button.scrollIntoViewIfNeeded();
    const place = (await button.boundingBox())!;
    expect(place.x).toBeGreaterThanOrEqual(box.x);
    expect(place.x + place.width).toBeLessThanOrEqual(box.x + box.width);
  }
  await dialog.getByRole("button", { name: "Save log" }).click({ trial: true });
});

test("Trying a failed log again reuses its key", async ({ page, context }) => {
  await mockLibrary(context);
  const keys: Array<string | undefined> = [];
  await context.route(/\/offline-log$/, (route) => {
    keys.push(route.request().headers()["idempotency-key"]);
    return keys.length === 1 ? route.abort() : route.fallback();
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/library");
  await page.getByRole("button", { name: "Options for The Timeless Way of Building" }).click();
  await page.getByRole("menuitem", { name: "Log reading" }).click();
  const save = logDialog(page).getByRole("button", { name: "Save log" });
  await save.click();
  await expect(page.getByText("Can't reach the server.")).toBeVisible();
  await save.click();
  await expect(logDialog(page)).toBeHidden();
  expect(keys).toHaveLength(2);
  expect(keys[1]).toBe(keys[0]);
});
