import { expect, test } from "@playwright/test";
import type { BrowserContext, Page } from "@playwright/test";
import JSZip from "jszip";
import { epubFixture, mockReader, pdfFixture } from "./reader-fixtures";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const STORAGE = "https://test-account.r2.cloudflarestorage.com";

/** Every policy message, from the page and from the chapter frames inside it. */
function watchPolicy(page: Page) {
  const messages: Array<string> = [];
  page.on("console", (message) => {
    if (/content.security.policy/i.test(message.text())) {
      messages.push(message.text());
    }
  });
  return messages;
}

/** An EPUB that uses its own stylesheet, picture and SVG, and tries to load others from outside. */
async function richEpub(outside: boolean) {
  const { bytes } = await epubFixture();
  const zip = await JSZip.loadAsync(bytes);
  zip.file("OPS/style.css", "h1{color:rgb(1, 2, 3)!important}");
  zip.file("OPS/dot.png", PNG);
  zip.file(
    "OPS/book.opf",
    (await zip.file("OPS/book.opf")!.async("string")).replace(
      "</manifest>",
      '<item id="css" href="style.css" media-type="text/css"/><item id="dot" href="dot.png" media-type="image/png"/></manifest>',
    ),
  );
  zip.file(
    "OPS/one.xhtml",
    (await zip.file("OPS/one.xhtml")!.async("string"))
      .replace(
        "</head>",
        `<link rel="stylesheet" href="style.css"/>${outside ? '<link rel="stylesheet" href="https://tracker.test/book.css"/>' : ""}</head>`,
      )
      .replace(
        "</h1>",
        `</h1><img id="own" src="dot.png" alt=""/>${outside ? '<img id="outside" src="https://tracker.test/pixel.png" alt=""/>' : ""}`,
      ),
  );
  return zip.generateAsync({ type: "nodebuffer" });
}

/** The book comes from the storage host, as it does in real use. */
async function serveFromStorage(context: BrowserContext, format: "epub" | "pdf", bytes?: Buffer) {
  await context.route("**/file-url", (route) =>
    route.fulfill({ json: { url: `${STORAGE}/book`, format, byteSize: 1000 } }),
  );
  await context.route(`${STORAGE}/**`, (route) =>
    route.fulfill({
      body: bytes ?? pdfFixture(),
      headers: { "access-control-allow-origin": "*", "content-type": "application/octet-stream" },
    }),
  );
}

test("every page sends the security headers", async ({ request }) => {
  for (const path of ["/", "/sign-in", "/privacy", "/sw.js"]) {
    const headers = (await request.get(path)).headers();
    const csp = headers["content-security-policy"] ?? "";
    for (const rule of [
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ]) {
      expect(csp, `${path}: ${rule}`).toContain(rule);
    }
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["cross-origin-opener-policy"]).toBe("same-origin");
    expect(headers["permissions-policy"]).toContain("camera=()");
  }
});

test("pdf.js files are cached for a day, not forever", async ({ request }) => {
  const response = await request.get("/pdfjs/version.txt");
  expect(response.ok()).toBe(true);
  expect(response.headers()["cache-control"]).toContain("max-age=86400");
});

test("the install worker doesn't handle requests", async ({ request }) => {
  const source = await (await request.get("/sw.js")).text();
  expect(source).toContain("skipWaiting");
  expect(source).not.toMatch(/addEventListener\(\s*["']fetch/);
});

test("public pages work under the policy", async ({ page }) => {
  test.slow(); // the dev server compiles each page on first use
  const messages = watchPolicy(page);
  await page.route(/\/api\//, (route) => route.fulfill({ json: null }));
  for (const path of ["/", "/sign-in", "/sign-up", "/privacy", "/terms"]) {
    await page.goto(path);
    await expect(page.locator("h1").first()).toBeVisible();
  }
  // The theme script is inline: it must still run before the page paints.
  await page.evaluate(() => localStorage.setItem("theme", "dark"));
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  expect(messages).toEqual([]);
});

test("a PDF from storage opens under the policy", async ({ page, context }) => {
  test.slow();
  await mockReader(context, "pdf");
  await serveFromStorage(context, "pdf");
  const messages = watchPolicy(page);
  await page.goto("/read/reader-test");
  await expect(page.locator(".pdf-page canvas").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.pdf-page[data-page="2"] .textLayer')).toContainText("garden");
  expect(messages).toEqual([]);
});

test("an EPUB from storage keeps its own style and picture", async ({ page, context }) => {
  test.slow();
  await mockReader(context, "epub");
  await serveFromStorage(context, "epub", await richEpub(false));
  const messages = watchPolicy(page);
  await page.goto("/read/reader-test");
  const chapter = page.frameLocator(".epub-host iframe").first();
  await expect(chapter.locator("h1")).toHaveCSS("color", "rgb(1, 2, 3)", { timeout: 30_000 });
  await expect
    .poll(() => chapter.locator("#own").evaluate((image) => (image as HTMLImageElement).naturalWidth))
    .toBe(1);
  expect(messages).toEqual([]);
});

test("an EPUB can't load anything from another site", async ({ page, context }) => {
  test.slow();
  const outside: Array<string> = [];
  await context.route("https://tracker.test/**", (route) => {
    outside.push(route.request().url());
    return route.fulfill({ body: PNG, contentType: "image/png" });
  });
  await mockReader(context, "epub");
  await serveFromStorage(context, "epub", await richEpub(true));
  await page.goto("/read/reader-test");
  const chapter = page.frameLocator(".epub-host iframe").first();
  await expect(chapter.locator("h1")).toBeVisible({ timeout: 30_000 });
  await expect(chapter.locator("#own")).toHaveCount(1);
  await page.waitForTimeout(500);
  expect(outside).toEqual([]);
});

test("the library shows covers and uploads to storage under the policy", async ({ page, context }) => {
  test.slow();
  await mockReader(context, "pdf");
  const now = "2026-12-01T00:00:00Z";
  const user = { id: "u", name: "Reader", email: "r@example.com", emailVerified: true, createdAt: now, updatedAt: now };
  await context.route("**/api/auth/get-session", (route) =>
    route.fulfill({
      json: { user, session: { id: "s", userId: "u", expiresAt: "2099-01-01T00:00:00Z", createdAt: now, updatedAt: now } },
    }),
  );
  await context.route("**/api/v1/me", (route) =>
    route.fulfill({
      json: {
        user,
        library: { bookCount: 1, usedBytes: 1, quotaBytes: 1e8, maxFileBytes: 5e7, uploadsEnabled: true },
      },
    }),
  );
  const book = {
    id: "b1", title: "Walden", author: null, format: "pdf", byteSize: 1, totalPages: 1, totalChars: null,
    hasCover: true, coverUrl: `${STORAGE}/cover.png?sig=1`, createdAt: now, updatedAt: now,
  };
  await context.route("**/api/v1/books", (route) => route.fulfill({ json: { books: [book] } }));
  await context.route("**/books/upload-request", (route) =>
    route.fulfill({ json: { uploadId: "up", uploadUrl: `${STORAGE}/put`, method: "PUT", headers: {} } }),
  );
  await context.route("**/books/finalize", (route) => route.fulfill({ json: { book } }));
  await context.route(`${STORAGE}/**`, (route) =>
    route.fulfill({
      body: PNG,
      headers: {
        "content-type": "image/png",
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "PUT",
      },
    }),
  );
  const messages = watchPolicy(page);
  await page.goto("/library");
  await expect(page.locator(".r5-cover-img.opacity-100")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Upload book", exact: true }).click();
  await page
    .getByLabel("Choose books to upload")
    .setInputFiles({ name: "a.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF") });
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Upload", exact: true }).click();
  await expect(dialog.getByText("Added to your library")).toBeVisible();
  expect(messages).toEqual([]);
});
