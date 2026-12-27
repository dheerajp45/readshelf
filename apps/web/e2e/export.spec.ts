import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import type { BrowserContext, Download, Locator, Page } from "@playwright/test";
import { APP_URL, mockReader } from "./reader-fixtures";

const MARKDOWN = "# Walden\n\n## Highlights\n\n> Simplify, simplify.\n";
const CSV = '"Book","Author","Type","Place","Color","Highlight","Note"\r\n';

/** The export routes only; registered after the page mock, so these answer first. */
async function mockExport(context: BrowserContext) {
  const state = { requests: [] as Array<string>, fails: 0 };
  await context.route(/\/api\/v1\/(?:books\/[^/]+\/)?export\?/, async (route) => {
    const url = new URL(route.request().url());
    state.requests.push(`${url.pathname}${url.search}`);
    if (state.fails > 0) {
      state.fails--;
      return route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "DOWN", message: "The server is busy just now." } }),
      });
    }
    const csv = url.searchParams.get("format") === "csv";
    const name = url.pathname === "/api/v1/export" ? "readshelf" : "Walden";
    return route.fulfill({
      body: csv ? CSV : MARKDOWN,
      contentType: csv ? "text/csv; charset=utf-8" : "text/markdown; charset=utf-8",
      headers: {
        "content-disposition": `attachment; filename="${name}-highlights.${csv ? "csv" : "md"}"`,
      },
    });
  });
  return state;
}

/** Signed in, with one book on the shelf. */
async function mockShelf(context: BrowserContext) {
  const user = {
    id: "export-test-user",
    name: "Test Reader",
    email: "reader@example.com",
    emailVerified: true,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
  };
  await context.addCookies([
    {
      name: "better-auth.session_token",
      value: "export-test-session",
      url: `${APP_URL}/`,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  await context.route(/\/api\//, async (route) => {
    const path = new URL(route.request().url()).pathname;
    const respond = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (path === "/api/auth/get-session") {
      return respond({
        user,
        session: { id: "export-test-session", userId: user.id, expiresAt: "2099-01-01T00:00:00Z" },
      });
    }
    if (path === "/api/v1/me") {
      return respond({
        user,
        library: {
          bookCount: 1,
          usedBytes: 1000,
          quotaBytes: 250_000_000,
          maxFileBytes: 50_000_000,
          uploadsEnabled: true,
        },
      });
    }
    if (path === "/api/v1/books") {
      return respond({
        books: [
          {
            id: "walden",
            title: "Walden",
            author: "Henry David Thoreau",
            format: "pdf",
            byteSize: 1000,
            totalPages: 300,
            totalChars: null,
            percentComplete: 10,
            createdAt: "2026-12-01T00:00:00Z",
            updatedAt: "2026-12-01T00:00:00Z",
          },
        ],
      });
    }
    return respond({ error: { code: "TEST_NOT_MOCKED", message: path } }, 404);
  });
}

async function downloadFrom(page: Page, button: Locator): Promise<Download> {
  const download = page.waitForEvent("download");
  await button.click();
  return download;
}

async function expectComfortable(choices: Locator) {
  for (const name of [/^Copy as Markdown/, /^Download as Markdown/, /^Download as CSV/]) {
    const box = await choices.getByRole("button", { name }).boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
}

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

for (const [width, theme] of [
  [1280, "light"],
  [375, "dark"],
] as const) {
  test(`a book's menu exports it at ${width}px in ${theme}`, async ({
    page,
    context,
  }, testInfo) => {
    await mockShelf(context);
    const exports = await mockExport(context);
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    await page.setViewportSize({ width, height: 812 });
    await page.goto("/library");
    // The Next dev badge covers the bottom choice of the sheet on phones.
    await page.addStyleTag({ content: "nextjs-portal { display: none }" });

    const options = page.getByRole("button", { name: "Options for Walden" });
    await options.click();
    await page.getByText("Export highlights and notes", { exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Export highlights and notes" });
    await expect(dialog).toContainText("“Walden”");
    await expectComfortable(dialog);
    expect(await overflow(page)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: testInfo.outputPath(`library-export-${width}.png`) });

    await dialog.getByRole("button", { name: /^Copy as Markdown/ }).click();
    await expect(page.getByText("Copied", { exact: true })).toBeVisible();
    // Windows puts its own line endings on the clipboard
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied.replaceAll("\r\n", "\n")).toBe(MARKDOWN);

    const markdown = await downloadFrom(
      page,
      dialog.getByRole("button", { name: /^Download as Markdown/ }),
    );
    expect(markdown.suggestedFilename()).toBe("Walden-highlights.md");
    expect(await readFile(await markdown.path(), "utf8")).toBe(MARKDOWN);

    const csv = await downloadFrom(page, dialog.getByRole("button", { name: /^Download as CSV/ }));
    expect(csv.suggestedFilename()).toBe("Walden-highlights.csv");
    expect(exports.requests).toEqual([
      "/api/v1/books/walden/export?format=md",
      "/api/v1/books/walden/export?format=md",
      "/api/v1/books/walden/export?format=csv",
    ]);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(options).toBeFocused();
  });
}

test("a failed export says why and can be tried again", async ({ page, context }) => {
  await mockShelf(context);
  const exports = await mockExport(context);
  exports.fails = 1;
  await page.goto("/settings/export");

  await page.getByRole("button", { name: /^Download as Markdown/ }).click();
  const alert = page.getByRole("alert").filter({ hasText: "The server is busy just now." });
  await expect(alert).toBeVisible();

  const download = await downloadFrom(page, alert.getByRole("button", { name: "Try again" }));
  expect(download.suggestedFilename()).toBe("readshelf-highlights.md");
  await expect(alert).toBeHidden();
});

for (const [width, theme] of [
  [1280, "light"],
  [375, "dark"],
] as const) {
  test(`Settings exports every book at ${width}px in ${theme}`, async ({
    page,
    context,
  }, testInfo) => {
    await mockShelf(context);
    const exports = await mockExport(context);
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    await page.setViewportSize({ width, height: 812 });
    await page.goto("/settings/export");

    await expect(page.getByText("Export all highlights and notes", { exact: true })).toBeVisible();
    await expectComfortable(page.locator("main"));
    expect(await overflow(page)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: testInfo.outputPath(`settings-export-${width}.png`) });

    const csv = await downloadFrom(page, page.getByRole("button", { name: /^Download as CSV/ }));
    expect(csv.suggestedFilename()).toBe("readshelf-highlights.csv");
    expect(exports.requests).toEqual(["/api/v1/export?format=csv"]);
  });
}

for (const [width, theme] of [
  [1280, "light"],
  [375, "dark"],
] as const) {
  test(`the Annotations panel exports by keyboard at ${width}px in ${theme}`, async ({
    page,
    context,
  }, testInfo) => {
    const reader = await mockReader(context, "pdf");
    reader.highlights.push({
      id: "highlights-1",
      bookId: "reader-test",
      position: { page: 2 },
      textSnapshot: "a different perspective",
      color: "yellow",
    });
    const exports = await mockExport(context);
    // Order of the delete and the export, as they reach the server
    const calls: Array<string> = [];
    context.on("request", (request) => {
      const { pathname } = new URL(request.url());
      if (request.method() === "DELETE" || pathname.endsWith("/export")) {
        calls.push(`${request.method()} ${pathname}`);
      }
    });
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    await page.setViewportSize({ width, height: 812 });
    await page.goto("/read/reader-test");

    if (width < 768) {
      await page.getByRole("button", { name: "Reader tools" }).click();
    }
    await page.getByRole("button", { name: "Annotations", exact: true }).click();
    await page.getByRole("tab", { name: /Highlights/ }).click();
    // Removed but still undoable: it must be gone before the file is made
    await page.getByRole("button", { name: "Remove", exact: true }).click();

    const button = page.getByRole("button", { name: "Export highlights and notes" });
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(width < 768 ? 44 : 32);
    await page.screenshot({ path: testInfo.outputPath(`panel-${width}.png`) });
    await button.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Export highlights and notes" });
    await expect(dialog).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`panel-export-${width}.png`) });

    const choice = dialog.getByRole("button", { name: /^Download as Markdown/ });
    await choice.focus();
    const download = page.waitForEvent("download");
    await page.keyboard.press("Enter");
    expect((await download).suggestedFilename()).toBe("Walden-highlights.md");
    expect(exports.requests).toEqual(["/api/v1/books/reader-test/export?format=md"]);
    expect(calls).toEqual([
      "DELETE /api/v1/highlights/highlights-1",
      "GET /api/v1/books/reader-test/export",
    ]);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(button).toBeFocused();
  });
}
