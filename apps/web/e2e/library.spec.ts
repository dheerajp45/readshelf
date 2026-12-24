import { expect, test } from "@playwright/test";
import type { BrowserContext } from "@playwright/test";
import type { Book } from "../src/lib/api";

const user = {
  id: "library-test-user",
  name: "Test Reader",
  email: "reader@example.com",
  emailVerified: true,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
};
const titles = [
  "The Timeless Way of Building",
  "The Design of Everyday Things",
  "A Very Long Book Title About Reading, Remembering, and Returning to Your Favourite Chapters",
  "Walden",
  "A Room of One's Own",
  "Invisible Cities",
];
const fixtureBooks: Array<Book> = titles.map((title, index) => ({
  id: `book-${index}`,
  title,
  author: [
    "Christopher Alexander",
    "Don Norman",
    null,
    "Henry David Thoreau",
    "Virginia Woolf",
    "Italo Calvino",
  ][index],
  format: index % 2 ? "epub" : "pdf",
  byteSize: 8_000_000,
  totalPages: index % 2 ? null : 318,
  totalChars: index % 2 ? 100_000 : null,
  percentComplete: [45, 100, 0, 12, 0, 0][index],
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-10T00:00:00Z",
  currentPosition:
    index === 0 ? { page: 142 } : index === 1 ? { spineIndex: 9, charOffset: 100 } : null,
  progressUpdatedAt:
    index === 0 ? "2026-12-09T12:00:00Z" : index === 1 ? "2026-12-08T12:00:00Z" : null,
}));

async function mockLibrary(
  context: BrowserContext,
  options: { empty?: boolean; full?: boolean; error?: boolean; loading?: boolean } = {},
) {
  await context.addCookies([
    {
      name: "better-auth.session_token",
      value: "library-test-session",
      url: "http://localhost:3000/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  const state = {
    books: options.empty ? [] : structuredClone(fixtureBooks),
    error: options.error ?? false,
    loading: options.loading ?? false,
    deleted: [] as Array<string>,
    downloads: 0,
  };
  await context.route(/\/api\//, async (route) => {
    const path = new URL(route.request().url()).pathname;
    const respond = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (path === "/api/auth/get-session") {
      return respond({
        user,
        session: {
          id: "library-test-session",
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
          usedBytes: options.full ? 250_000_000 : state.books.length * 8_000_000,
          quotaBytes: 250_000_000,
          maxFileBytes: 50_000_000,
          uploadsEnabled: true,
        },
      });
    }
    if (path === "/api/v1/books") {
      if (state.loading) {
        return;
      }
      if (state.error) {
        return respond(
          { error: { code: "UNAVAILABLE", message: "Try loading your shelf again." } },
          503,
        );
      }
      return respond({ books: state.books });
    }
    if (path.endsWith("/file-url")) {
      state.downloads++;
      return respond({ url: "http://localhost:3000/test-download.pdf" });
    }
    if (path.startsWith("/api/v1/books/book-")) {
      const id = path.split("/").at(-1)!;
      if (route.request().method() === "PATCH") {
        const book = state.books.find((book) => book.id === id)!;
        Object.assign(book, route.request().postDataJSON());
        // Metadata responses may omit the library-only resume fields.
        const { currentPosition: _place, progressUpdatedAt: _date, ...metadata } = book;
        return respond({ book: metadata });
      }
      if (route.request().method() === "DELETE") {
        state.deleted.push(id);
        state.books = state.books.filter((book) => book.id !== id);
        return route.fulfill({ status: 204 });
      }
    }
    return respond({ error: { code: "TEST_NOT_MOCKED", message: path } }, 404);
  });
  return state;
}

for (const theme of ["light", "dark"] as const) {
  test(`Library grid and list fit all sizes in ${theme}`, async ({ page, context }, testInfo) => {
    await mockLibrary(context);
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    for (const width of [375, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/library");
      await expect(page.getByRole("heading", { name: "Library", exact: true })).toBeVisible();
      await expect(
        page.getByRole("list", { name: "Books", exact: true }).locator(":scope > li"),
      ).toHaveCount(6);
      await expect(
        page.getByRole("link", { name: `Read ${titles[0]}`, exact: true }),
      ).toHaveAttribute("href", "/read/book-0");
      await expect(page.locator("html")).toHaveClass(new RegExp(theme));
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page.screenshot({
        path: testInfo.outputPath(`grid-${theme}-${width}.png`),
        fullPage: true,
        animations: "disabled",
      });
      await page.getByRole("button", { name: "List", exact: true }).click();
      await expect(page.getByRole("button", { name: "List", exact: true })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page.screenshot({
        path: testInfo.outputPath(`list-${theme}-${width}.png`),
        fullPage: true,
        animations: "disabled",
      });
    }
  });
}

test("Search, metadata editing, menus, download and confirmed deletion remain functional", async ({
  page,
  context,
}) => {
  const state = await mockLibrary(context);
  await context.route("**/test-download.pdf", (route) =>
    route.fulfill({ contentType: "application/pdf", body: "%PDF-test" }),
  );
  await page.goto("/library");
  const search = page.getByRole("searchbox");
  await search.fill("  VIRGINIA  ");
  await expect(
    page.getByRole("list", { name: "Books", exact: true }).locator(":scope > li"),
  ).toHaveCount(1);
  await search.fill("missing title");
  await expect(page.getByRole("heading", { name: /No books match/ })).toBeVisible();
  await page.getByRole("button", { name: "Clear search", exact: true }).first().click();
  const menu = page.getByRole("button", { name: `Options for ${titles[0]}` });
  await menu.click();
  await page.getByRole("menuitem", { name: "Edit details" }).click();
  await page.getByRole("textbox", { name: "Title", exact: true }).fill("A renamed book");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "A renamed book", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Options for A renamed book" }).click();
  const popup = page.waitForEvent("popup");
  await page.getByRole("menuitem", { name: "Download file" }).click();
  await (await popup).close();
  expect(state.downloads).toBe(1);
  await page.getByRole("button", { name: "Options for A renamed book" }).click();
  await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("alertdialog")).toContainText("A renamed book");
  expect(state.deleted).toEqual([]);
  await page.getByRole("button", { name: "Keep it" }).click();
  expect(state.deleted).toEqual([]);
  await page.getByRole("button", { name: "Options for A renamed book" }).click();
  await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Delete book", exact: true }).click();
  await expect(
    page.getByRole("list", { name: "Books", exact: true }).locator(":scope > li"),
  ).toHaveCount(5);
  expect(state.deleted).toEqual(["book-0"]);
});

test("Empty, failed, quota and loading states are honest", async ({ page, context }, testInfo) => {
  const state = await mockLibrary(context, { empty: true, error: true });
  await page.goto("/library");
  await expect(page.getByRole("heading", { name: "Your library didn't load." })).toBeVisible({
    timeout: 15_000,
  });
  state.error = false;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your shelf is empty" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Continue reading" })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("empty.png"), fullPage: true });
  state.loading = true;
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByRole("status", { name: "Loading books" })).toBeVisible();
  expect(
    await page
      .locator(".library-grid")
      .evaluate((element) => getComputedStyle(element).animationName),
  ).toBe("none");
});

test("Mobile navigation, theme, full quota and upload dialog", async ({
  page,
  context,
}, testInfo) => {
  await mockLibrary(context, { full: true });
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/library");
  await expect(page.getByText("Your library storage is full.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Upload book", exact: true })).toBeDisabled();
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link")).toHaveText(["Home", "Library", "Analytics", "Settings"]);
  await expect(nav.getByRole("link", { name: "Library" })).toHaveAttribute("aria-current", "page");
  // The theme toggle lives in the desktop top bar; mobile shows the floating dock.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole("button", { name: "Toggle color theme" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.setViewportSize({ width: 375, height: 667 });
  await expect(nav).toHaveCSS("background-color", "rgb(37, 37, 44)");
  await page.screenshot({ path: testInfo.outputPath("mobile-navigation.png"), fullPage: true });
});

test("Upload validation, pending lock, success and failure", async ({
  page,
  context,
}, testInfo) => {
  const state = await mockLibrary(context, { empty: true });
  let requests = 0;
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await context.route("**/api/v1/books/upload-request", async (route) => {
    requests++;
    expect(route.request().postDataJSON().rightsAcknowledged).toBe(true);
    await gate;
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        uploadId: "upload-1",
        uploadUrl: "http://localhost:3000/test-storage",
        method: "PUT",
        headers: {},
      }),
    });
  });
  await context.route("**/test-storage", (route) => route.fulfill({ status: 200 }));
  await context.route("**/api/v1/books/finalize", async (route) => {
    state.books.push(fixtureBooks[0]);
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ book: fixtureBooks[0] }),
    });
  });
  await page.setViewportSize({ width: 375, height: 667 });
  await page.addInitScript(() => localStorage.setItem("theme", "dark"));
  await page.goto("/library");
  await page.getByRole("button", { name: "Upload book", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await page
    .getByLabel("Choose books to upload")
    .setInputFiles({ name: "wrong.txt", mimeType: "text/plain", buffer: Buffer.from("test") });
  await expect(dialog.getByRole("alert")).toHaveText(
    "Not added. Only PDF and EPUB files can be uploaded.",
  );
  await page
    .getByLabel("Choose books to upload")
    .setInputFiles({
      name: "book.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-test"),
    });
  await expect(dialog.getByRole("button", { name: "Upload", exact: true })).toBeDisabled();
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Upload", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Upload", exact: true })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("upload-pending-dark-mobile.png"),
    fullPage: true,
        animations: "disabled",
  });
  release();
  await expect(dialog.getByText("Added to your library")).toBeVisible();
  expect(requests).toBe(1);
  await dialog.getByRole("button", { name: "Done", exact: true }).click();
  await expect(
    page.getByRole("list", { name: "Books", exact: true }).locator(":scope > li"),
  ).toHaveCount(1);
  await context.route("**/api/v1/books/upload-request", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        error: { code: "UNAVAILABLE", message: "Upload failed. Try again." },
      }),
    }),
  );
  await page.getByRole("button", { name: "Upload book", exact: true }).click();
  await page
    .getByLabel("Choose books to upload")
    .setInputFiles({
      name: "book.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-test"),
    });
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Upload", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Upload failed. Try again.");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("Account menu has shortcuts and leaves the theme to the top-bar icon", async ({
  page,
  context,
}) => {
  await mockLibrary(context);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/library");
  await page.getByRole("button", { name: "Account menu" }).click();
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitem")).toHaveText([
    "Account settings",
    "Reading settings",
    "Your devices",
    "Sign out",
  ]);
  await expect(menu.getByRole("menuitemradio")).toHaveCount(0);
  await menu.getByRole("menuitem", { name: "Reading settings" }).click();
  await expect(page).toHaveURL(/\/settings#settings-reading$/);
});

test("One section search: shortcut, URL, Escape, hand-off from Home and saved sort", async ({
  page,
  context,
}) => {
  await mockLibrary(context);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/analytics");
  const search = page.getByRole("searchbox");
  await expect(search).toHaveCount(1);
  // The shortcut is live once the signed-in shell has hydrated.
  await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(search).toBeFocused();
  await search.fill("walden");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/library\?q=walden$/);
  const books = page.getByRole("list", { name: "Books", exact: true }).locator(":scope > li");
  await expect(books).toHaveCount(1);
  await page.reload();
  await expect(search).toHaveValue("walden");
  await expect(books).toHaveCount(1);
  await search.press("Escape");
  await expect(search).toHaveValue("");
  await expect(page).toHaveURL(/\/library$/);
  await expect(books).toHaveCount(6);
  await search.press("Escape");
  await expect(search).not.toBeFocused();
  // Typing replaces the entry, so one Back leaves the Library.
  await page.goBack();
  await expect(page).toHaveURL(/\/analytics$/);

  await page.goto("/library");
  await page.getByRole("button", { name: "Sort by Last read" }).click();
  await page.getByRole("menuitemradio", { name: "Title", exact: true }).click();
  await expect(page.getByRole("menu")).toHaveCount(0);
  await page.reload();
  await page.getByRole("button", { name: "Sort by Title" }).click();
  await expect(page.getByRole("menuitemradio", { name: "Title", exact: true })).toBeChecked();
  await page.keyboard.press("Escape");

  await page.setViewportSize({ width: 375, height: 667 });
  await expect(search).toHaveCount(1);
  await search.fill("calvino");
  await expect(books).toHaveCount(1);
  await expect(page).toHaveURL(/\/library\?q=calvino$/);
});
