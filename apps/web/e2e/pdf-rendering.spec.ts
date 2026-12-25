import { expect, test } from "@playwright/test";
import type { BrowserContext, Page } from "@playwright/test";
import { samplePdf, textPages } from "./pdf-samples";
import { mockReader } from "./reader-fixtures";

// WebKit sends service worker requests past the mocked routes.
test.use({ serviceWorkers: "block" });

const PHONE_PAGE_PIXELS = 5_242_880;

type View = { mode: "pages" | "scroll"; fit: "custom" | "width" | "page"; zoom?: number };

/** Open `bytes` in the reader at `start`, with the API mocked. */
async function openPdf(
  page: Page,
  context: BrowserContext,
  bytes: Buffer,
  view: View,
  { start = 1, highlights = [] as Array<Record<string, unknown>> } = {},
) {
  const state = await mockReader(context, "pdf");
  state.preferences = { pdf: view };
  state.progress.currentPosition = { page: start };
  state.highlights = highlights;
  await context.route("**/reader-fixture-book", (route) =>
    route.fulfill({
      body: bytes,
      contentType: "application/pdf",
      headers: { "access-control-allow-origin": "*" },
    }),
  );
  await page.goto("/read/reader-test");
}

const pageBox = (page: Page, n: number) => page.locator(`.pdf-page[data-page="${n}"]`);

const settled = async (page: Page, n: number, text: string) => {
  await expect(pageBox(page, n).locator(".textLayer")).toContainText(text, { timeout: 25_000 });
  await expect(page.locator(".reader-restoring")).toHaveCount(0);
};

/** Average colour of a small patch, at fractions of the painted canvas. */
const colourAt = (page: Page, n: number, x: number, y: number) =>
  pageBox(page, n)
    .locator("canvas")
    .evaluate(
      (element, at) => {
        const canvas = element as HTMLCanvasElement;
        const context = canvas.getContext("2d");
        if (!context || !canvas.width) {
          return null;
        }
        const pixel = context.getImageData(
          Math.floor(canvas.width * at.x),
          Math.floor(canvas.height * at.y),
          1,
          1,
        ).data;
        return Array.from(pixel.slice(0, 3))
          .map((value) => (value > 128 ? 1 : 0))
          .join("");
      },
      { x, y },
    );

const canvasPixels = (page: Page) =>
  page.evaluate(() => {
    const each = [...document.querySelectorAll<HTMLCanvasElement>(".pdf-page canvas")].map(
      (canvas) => canvas.width * canvas.height,
    );
    return { each, max: Math.max(0, ...each), total: each.reduce((a, b) => a + b, 0) };
  });

test("scanned images and Japanese text without an embedded font render", async ({
  page,
  context,
}) => {
  const assets: Array<string> = [];
  context.on("response", (response) => {
    const { pathname } = new URL(response.url());
    if (pathname.startsWith("/pdfjs/")) {
      assets.push(`${response.status()} ${pathname}`);
    }
  });
  const bytes = samplePdf([
    { width: 300, height: 300, image: "jpeg2000" },
    { width: 300, height: 300, image: "jbig2" },
    // 読書 ("reading") in Shift-JIS.
    { width: 300, height: 300, content: "BT /F2 100 Tf 40 110 Td <93C78F91> Tj ET" },
  ]);
  await openPdf(page, context, bytes, { mode: "scroll", fit: "custom", zoom: 0.8 });
  await expect.poll(() => colourAt(page, 1, 0.25, 0.5), { timeout: 25_000 }).toBe("100");
  await expect.poll(() => colourAt(page, 1, 0.75, 0.5)).toBe("111");
  await expect.poll(() => colourAt(page, 2, 0.25, 0.5)).toBe("000");
  await expect.poll(() => colourAt(page, 2, 0.75, 0.5)).toBe("111");
  await settled(page, 3, "読書");
  const ink = await pageBox(page, 3)
    .locator("canvas")
    .evaluate((element) => {
      const canvas = element as HTMLCanvasElement;
      const data = canvas.getContext("2d")?.getImageData(0, 0, canvas.width, canvas.height).data;
      return data?.filter((value, i) => i % 4 === 0 && value < 128).length ?? 0;
    });
  expect(ink).toBeGreaterThan(300);
  expect(assets).toContain("200 /pdfjs/wasm/openjpeg.wasm");
  expect(assets).toContain("200 /pdfjs/wasm/jbig2.wasm");
  expect(assets).toContain("200 /pdfjs/cmaps/90ms-RKSJ-H.bcmap");
});

test("one wide page leaves its neighbours centred and keeps the zoom steady", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 800, height: 700 });
  const bytes = samplePdf(textPages(8, { 3: { width: 2400, height: 600 } }));
  await openPdf(page, context, bytes, { mode: "scroll", fit: "custom", zoom: 1 }, { start: 2 });
  await settled(page, 2, "Page number 2");
  await expect
    .poll(() => pageBox(page, 3).evaluate((el) => Math.round(el.getBoundingClientRect().width)))
    .toBe(2400);
  const desk = page.locator(".reader-desk");
  const offCentre = (n: number) =>
    page.evaluate((number) => {
      const stage = document.querySelector(".reader-desk")!;
      const box = document.querySelector(`.pdf-page[data-page="${number}"]`)!;
      const a = stage.getBoundingClientRect();
      const b = box.getBoundingClientRect();
      return Math.abs(a.left + stage.clientWidth / 2 - (b.left + b.width / 2));
    }, n);
  expect(await offCentre(2)).toBeLessThan(2);
  // Reading the far side of the wide page doesn't drag the others along.
  await desk.evaluate((el) => {
    el.scrollLeft = el.scrollWidth;
  });
  expect(await offCentre(2)).toBeLessThan(2);
  const wideRight = await pageBox(page, 3).evaluate((el) => el.getBoundingClientRect().right);
  expect(wideRight).toBeLessThanOrEqual(800);
  await expect(page.locator(".reader-footer-place")).toContainText("Page 2 / 3");
});

test("Next page by mouse keeps the arrow keys working", async ({ page, context }) => {
  await openPdf(page, context, samplePdf(textPages(3)), { mode: "pages", fit: "page" });
  await settled(page, 1, "Page number 1");
  const footer = page.getByRole("contentinfo");
  await footer.getByRole("button", { name: "Next page" }).click();
  await settled(page, 2, "Page number 2");
  await page.keyboard.press("ArrowRight");
  await settled(page, 3, "Page number 3");
  await page.keyboard.press("ArrowLeft");
  await settled(page, 2, "Page number 2");
});

test("a page that can't be read offers a retry and the rest still opens", async ({
  page,
  context,
}) => {
  const bytes = samplePdf([...textPages(2), { broken: true }]);
  await openPdf(page, context, bytes, { mode: "pages", fit: "page" }, { start: 3 });
  const alert = pageBox(page, 3).getByRole("alert");
  await expect(alert).toContainText("Couldn’t show page 3", { timeout: 25_000 });
  await expect(page.locator(".reader-restoring")).toHaveCount(0);
  await alert.getByRole("button", { name: "Try again" }).click();
  await expect(alert).toContainText("Couldn’t show page 3");
  await page.getByRole("contentinfo").getByRole("button", { name: "Previous page" }).click();
  await settled(page, 2, "Page number 2");
});

test("a damaged file says so instead of loading forever", async ({ page, context }) => {
  await openPdf(page, context, Buffer.from("%PDF-1.7\nnot really a PDF"), {
    mode: "scroll",
    fit: "width",
  });
  await expect(page.getByText("Couldn’t open this PDF.").first()).toBeVisible({ timeout: 25_000 });
});

test.describe("on a phone", () => {
  test.use({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  });

  /** One-finger drag through the browser's own touch input. */
  async function drag(page: Page, from: [number, number], to: [number, number]) {
    const cdp = await page.context().newCDPSession(page);
    const send = (type: "touchStart" | "touchMove" | "touchEnd", at?: [number, number]) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: at ? [{ x: at[0], y: at[1] }] : [],
      });
    await send("touchStart", from);
    for (const step of [0.25, 0.5, 0.75, 1]) {
      await send("touchMove", [
        from[0] + (to[0] - from[0]) * step,
        from[1] + (to[1] - from[1]) * step,
      ]);
    }
    await send("touchEnd");
    await cdp.detach();
  }

  test("canvas memory stays capped at 3x zoom and layers stay aligned", async ({
    page,
    context,
  }) => {
    const highlight = {
      id: "h1",
      bookId: "reader-test",
      color: "yellow",
      position: { page: 5, rects: [{ x: 0.1, y: 0.1, w: 0.5, h: 0.04 }] },
    };
    const odd = { 7: { width: 3000, height: 3000 } };
    await openPdf(
      page,
      context,
      samplePdf(textPages(20, odd)),
      { mode: "scroll", fit: "custom", zoom: 3 },
      { start: 5, highlights: [highlight] },
    );
    await settled(page, 5, "Page number 5");
    // Scroll through the book, including the 9000 px page, and sample the live bitmaps.
    let peak = { max: 0, total: 0 };
    for (let step = 0; step < 24; step++) {
      const now = await canvasPixels(page);
      peak = { max: Math.max(peak.max, now.max), total: Math.max(peak.total, now.total) };
      await page.locator(".reader-desk").evaluate((el) => {
        el.scrollTop += 700;
      });
      await page.waitForTimeout(80);
    }
    test.info().annotations.push({
      type: "peak canvas memory",
      description: `${Math.round((peak.total * 4) / 1e6)} MB`,
    });
    expect(peak.max).toBeGreaterThan(1_000_000);
    expect(peak.max).toBeLessThanOrEqual(PHONE_PAGE_PIXELS);
    expect(peak.total).toBeLessThanOrEqual(3 * PHONE_PAGE_PIXELS);

    await page.locator('[data-page-slot="5"]').evaluate((el) => el.scrollIntoView());
    await settled(page, 5, "Page number 5");
    const layout = await pageBox(page, 5).evaluate((el) => {
      const box = el.getBoundingClientRect();
      const part = (selector: string) => {
        const r = el.querySelector(selector)!.getBoundingClientRect();
        return {
          x: (r.left - box.left) / box.width,
          y: (r.top - box.top) / box.height,
          w: r.width / box.width,
          h: r.height / box.height,
        };
      };
      const canvas = el.querySelector("canvas")!;
      return {
        bitmapPerCssPixel: canvas.width / box.width,
        canvas: part("canvas"),
        text: part(".textLayer"),
        highlight: part(".pdf-highlight-rect"),
        line: part(".textLayer span"),
      };
    });
    // The bitmap is smaller than device pixels here, yet every layer covers the same box.
    expect(layout.bitmapPerCssPixel).toBeLessThan(3);
    for (const layer of [layout.canvas, layout.text]) {
      expect(layer.x).toBeCloseTo(0, 3);
      expect(layer.y).toBeCloseTo(0, 3);
      expect(layer.w).toBeCloseTo(1, 3);
      expect(layer.h).toBeCloseTo(1, 3);
    }
    expect(layout.highlight.x).toBeCloseTo(0.1, 3);
    expect(layout.highlight.y).toBeCloseTo(0.1, 3);
    expect(layout.line.x).toBeCloseTo(60 / 612, 2);
  });

  test("swipes turn pages, but not when the page is zoomed wider than the screen", async ({
    page,
    context,
    browserName,
  }) => {
    test.skip(browserName !== "chromium", "Real touch input needs Chromium's test protocol");
    await openPdf(page, context, samplePdf(textPages(3)), { mode: "pages", fit: "width" });
    await settled(page, 1, "Page number 1");
    await drag(page, [300, 350], [80, 360]);
    await settled(page, 2, "Page number 2");
    await drag(page, [80, 350], [300, 340]);
    await settled(page, 1, "Page number 1");
    // Mostly vertical: a scroll, not a turn.
    await drag(page, [200, 500], [140, 250]);
    await expect(pageBox(page, 1)).toHaveCount(1);
  });

  test("tapping a saved highlight opens its editor", async ({ page, context }) => {
    const highlight = {
      id: "h1",
      bookId: "reader-test",
      color: "yellow",
      textSnapshot: "Page number 1 of the garden book",
      position: { page: 1, rects: [{ x: 0.1, y: 0.1, w: 0.5, h: 0.04 }] },
    };
    await openPdf(
      page,
      context,
      samplePdf(textPages(2)),
      { mode: "pages", fit: "width" },
      { highlights: [highlight] },
    );
    await settled(page, 1, "Page number 1");
    const spot = (await pageBox(page, 1).locator(".pdf-highlight-rect").boundingBox())!;
    await page.touchscreen.tap(spot.x + spot.width / 2, spot.y + spot.height / 2);
    await expect(page.getByRole("toolbar", { name: "Highlight actions" })).toBeVisible();
  });

  test("a sideways drag pans a zoomed page", async ({ page, context, browserName }) => {
    test.skip(browserName !== "chromium", "Real touch input needs Chromium's test protocol");
    await openPdf(page, context, samplePdf(textPages(3)), {
      mode: "pages",
      fit: "custom",
      zoom: 2,
    });
    await settled(page, 1, "Page number 1");
    await drag(page, [300, 350], [80, 350]);
    await expect
      .poll(() => page.locator(".reader-desk").evaluate((el) => el.scrollLeft))
      .toBeGreaterThan(50);
    await expect(pageBox(page, 1)).toHaveCount(1);
  });
});
