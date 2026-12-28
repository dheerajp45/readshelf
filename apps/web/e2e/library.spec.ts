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
  options: {
    empty?: boolean;
    full?: boolean;
    error?: boolean;
    loading?: boolean;
    books?: Array<Book>;
    unverified?: boolean;
  } = {},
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
    books: options.empty ? [] : structuredClone(options.books ?? fixtureBooks),
    error: options.error ?? false,
    loading: options.loading ?? false,
    deleted: [] as Array<string>,
    downloads: 0,
    coverLinks: 0,
    bookLists: 0,
    released: [] as Array<string>,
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
        user: { ...user, emailVerified: !options.unverified },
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
      state.bookLists++;
      return respond({ books: state.books });
    }
    if (path.endsWith("/file-url")) {
      state.downloads++;
      return respond({ url: "/test-download.pdf" });
    }
    if (path.endsWith("/cover-url")) {
      state.coverLinks++;
      return respond({ url: "/test-cover/fresh.png?sig=new", expiresAt: "2099-01-01T00:00:00Z" });
    }
    if (path.startsWith("/api/v1/books/uploads/")) {
      state.released.push(path.split("/").at(-1)!);
      return route.fulfill({ status: 204 });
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
  await expect(nav.getByRole("link")).toHaveText(["Home", "Library", "Highlights", "Analytics", "Settings"]);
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
        uploadUrl: "/test-storage",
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
  await expect(dialog.getByRole("button", { name: "Try again: book.pdf" })).toBeVisible();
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
    "Signed-in browsers",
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

const PDF_FILE = { name: "book.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-test") };

test("A failed upload continues, a cancelled one gives its space back, leaving asks first", async ({
  page,
  context,
}) => {
  const state = await mockLibrary(context, { empty: true });
  let requests = 0;
  await context.route("**/api/v1/books/upload-request", (route) =>
    route.fulfill({
      json: { uploadId: `upload-${++requests}`, uploadUrl: "/test-storage", method: "PUT", headers: {} },
    }),
  );
  let storage: "fail" | "hang" | "ok" = "fail";
  await context.route("**/test-storage", (route) =>
    storage === "hang" ? undefined : route.fulfill({ status: storage === "ok" ? 200 : 500 }),
  );
  await context.route("**/api/v1/books/finalize", (route) => {
    state.books.push(fixtureBooks[0]);
    return route.fulfill({ json: { book: fixtureBooks[0] } });
  });
  await page.goto("/library");
  await page.getByRole("button", { name: "Upload book", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await page.getByLabel("Choose books to upload").setInputFiles(PDF_FILE);
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Upload", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Storage didn't accept the file. Try again.");

  storage = "hang";
  const tryAgain = dialog.getByRole("button", { name: "Try again: book.pdf" });
  await tryAgain.click();
  await expect(dialog.getByRole("progressbar")).toBeVisible();
  expect(requests).toBe(1);

  const question = page.waitForEvent("dialog");
  void page.reload().catch(() => {}); // stopped by "Stay on this page"
  expect((await question).type()).toBe("beforeunload");
  await (await question).dismiss();

  await dialog.getByRole("button", { name: "Cancel upload", exact: true }).click();
  await expect(dialog.getByText("Cancelled. Nothing was added.")).toBeVisible();
  await expect.poll(() => state.released).toEqual(["upload-1"]);

  storage = "ok";
  await tryAgain.click();
  await expect(dialog.getByText("Added to your library")).toBeVisible();
  expect(requests).toBe(2);
});

test("An email account without Google can upload", async ({ page, context }) => {
  await mockLibrary(context, { unverified: true });
  await page.goto("/library");
  await expect(page.getByRole("button", { name: "Upload book", exact: true })).toBeEnabled();
  await expect(page.getByRole("link", { name: "connect Google in Settings" })).toHaveCount(0);
});

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const manyBooks = (count: number): Array<Book> =>
  Array.from({ length: count }, (_, index) => ({
    ...fixtureBooks[0],
    id: `book-${index}`,
    title: `Book ${String(index).padStart(3, "0")}`,
    hasCover: true,
    coverUrl: `/test-cover/${index}.png?sig=1`,
    progressUpdatedAt: new Date(Date.UTC(2026, 11, 20) - index * 60_000).toISOString(),
  }));

test("A big shelf: every book arrives, one menu, keyboard, search and scroll place", async ({
  page,
  context,
}) => {
  await mockLibrary(context, { books: manyBooks(200) });
  await context.route("**/test-cover/**", (route) =>
    route.fulfill({ body: PNG, contentType: "image/png" }),
  );
  await page.goto("/library");
  const books = page.getByRole("list", { name: "Books", exact: true }).locator(":scope > li");
  await expect(books).toHaveCount(200, { timeout: 20_000 });

  const button = page.getByRole("button", { name: "Options for Book 003" });
  await button.focus();
  const buttonBox = await button.boundingBox(); // hidden from roles while the menu is open
  await page.keyboard.press("Enter");
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitem", { name: "Read", exact: true })).toBeFocused();
  // Poll: the open animation scales the menu, so its edge moves for a moment.
  await expect
    .poll(async () => {
      const menuBox = await menu.boundingBox();
      return Math.abs(menuBox!.x + menuBox!.width - buttonBox!.x - buttonBox!.width);
    })
    .toBeLessThan(4);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(button).toBeFocused();

  const search = page.getByRole("searchbox");
  await search.fill("book 199");
  await expect(books).toHaveCount(1);
  await search.fill("");
  await expect(books).toHaveCount(200, { timeout: 20_000 });

  await page.getByRole("link", { name: "Read Book 150" }).scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => scrollY);
  expect(before).toBeGreaterThan(1000);
  await page.getByRole("link", { name: "Read Book 150" }).click();
  await expect(page).toHaveURL(/\/read\/book-150$/, { timeout: 20_000 });
  await page.goBack();
  await expect(books).toHaveCount(200, { timeout: 20_000 });
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before - 50);
});

test("Covers: links come with the list, load lazily, survive focus and renew once", async ({
  page,
  context,
}) => {
  const state = await mockLibrary(context, { books: manyBooks(200) });
  const images: Array<string> = [];
  await context.route("**/test-cover/**", (route) => {
    const url = new URL(route.request().url());
    images.push(url.pathname);
    const expired = url.pathname.endsWith("/1.png");
    return expired
      ? route.fulfill({ status: 403 })
      : route.fulfill({ body: PNG, contentType: "image/png" });
  });
  await page.clock.install();
  await page.goto("/library");
  const covers = page.locator(".r5-cover-img.opacity-100");
  await expect(covers.first()).toBeVisible();
  await expect.poll(() => images.includes("/test-cover/fresh.png")).toBe(true);
  expect(state.coverLinks).toBe(1);
  await page.waitForTimeout(300);
  const loaded = images.length;
  expect(loaded).toBeLessThan(120);
  await expect(covers.first()).toHaveAttribute("width", "240");

  // An hour later the list has new signatures for the same pictures.
  for (const book of state.books) {
    book.coverUrl = book.coverUrl!.replace("sig=1", "sig=2");
  }
  await page.clock.fastForward(5 * 60_000);
  const lists = state.bookLists;
  await page.evaluate(() => {
    document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
    window.dispatchEvent(new Event("focus"));
  });
  await expect.poll(() => state.bookLists).toBe(lists + 1);
  await page.waitForTimeout(500);
  expect(state.bookLists).toBe(lists + 1);
  expect(images.filter((path) => path === "/test-cover/0.png")).toHaveLength(1);
  expect(state.coverLinks).toBe(1);
});

for (const theme of ["light", "dark"] as const) {
  test(`Focus rings are at least 3:1 and touch areas 44px in ${theme}`, async ({ page, context }) => {
    await mockLibrary(context);
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto("/library");
    await expect(page.getByRole("link", { name: `Read ${titles[0]}` })).toBeVisible();
    const ratios = await page.evaluate(() => {
      const read = (name: string, scope: Element = document.documentElement) => {
        const probe = document.createElement("i");
        probe.style.color = `var(${name})`;
        scope.append(probe);
        const [r, g, b, a = 1] = getComputedStyle(probe).color.match(/[\d.]+/g)!.map(Number);
        probe.remove();
        const lum = [r, g, b]
          .map((v) => v / 255)
          .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
        return { alpha: a, lum: 0.2126 * lum[0] + 0.7152 * lum[1] + 0.0722 * lum[2] };
      };
      const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      const nav = document.querySelector(".bg-r5-nav-bg")!;
      const ring = read("--color-r5-focus");
      return [
        ring.alpha === 1 ? 21 : 0,
        ...["bg", "surface", "raised", "muted"].map((name) =>
          ratio(ring.lum, read(`--color-r5-${name}`).lum),
        ),
        ratio(read("--color-r5-focus", nav).lum, read("--color-r5-nav-bg", nav).lum),
      ];
    });
    for (const ratio of ratios) {
      expect(ratio).toBeGreaterThanOrEqual(3);
    }

    await page.getByRole("button", { name: "Upload book", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await page.getByLabel("Choose books to upload").setInputFiles(PDF_FILE);
    const box = await dialog.getByRole("checkbox").boundingBox();
    expect([box!.width, box!.height]).toEqual([20, 20]);
    for (const target of [
      dialog.getByRole("checkbox"),
      dialog.getByRole("button", { name: "Close" }),
      dialog.getByRole("button", { name: "Remove book.pdf" }),
    ]) {
      // The touch area can be an invisible ::after around a smaller control.
      const size = await target.evaluate((element) => {
        const own = element.getBoundingClientRect();
        const after = getComputedStyle(element, "::after");
        return after.content === "none"
          ? [own.width, own.height]
          : [
              Math.max(own.width, Number.parseFloat(after.width) || 0),
              Math.max(own.height, Number.parseFloat(after.height) || 0),
            ];
      });
      expect(Math.min(...size)).toBeGreaterThanOrEqual(44);
    }
  });
}

test("Removing a cover asks first, then shows the typographic cover", async ({ page, context }) => {
  const state = await mockLibrary(context, { books: manyBooks(1) });
  await context.route("**/test-cover/**", (route) =>
    route.fulfill({ body: PNG, contentType: "image/png" }),
  );
  const removed: Array<string> = [];
  await context.route("**/api/v1/books/book-0/cover", (route) => {
    removed.push(route.request().method());
    Object.assign(state.books[0], { hasCover: false, coverUrl: null });
    return route.fulfill({ status: 204 });
  });
  await page.goto("/library");
  await page.getByRole("button", { name: "Options for Book 000" }).click();
  await page.getByRole("menuitem", { name: "Edit details" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Remove cover", exact: true }).click();
  await dialog.getByRole("button", { name: "Keep it" }).click();
  expect(removed).toEqual([]);
  await dialog.getByRole("button", { name: "Remove cover", exact: true }).click();
  await dialog.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Upload cover" })).toBeVisible();
  await expect(page.locator(".r5-cover-img")).toHaveCount(0);
  expect(removed).toEqual(["DELETE"]);
});
