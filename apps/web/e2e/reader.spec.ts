import { expect, test } from "@playwright/test";
import type { BrowserContext, Page } from "@playwright/test";
import { mockReader } from "./reader-fixtures";

test("PDF scroll tracks and saves pages taller than the viewport at high zoom", async ({
  page,
  context,
}) => {
  const state = await mockReader(context, "pdf");
  state.preferences = { pdf: { mode: "scroll", fit: "custom", zoom: 2.5 } };
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/read/reader-test");
  const current = page.locator('.pdf-page[data-page="2"]');
  await expect(current.locator(".textLayer")).toContainText("garden", { timeout: 20_000 });
  await expect(current).toBeInViewport();
  const last = page.locator('.pdf-page[data-page="3"]');
  await expect(last.locator(".textLayer")).toContainText("Chapter 3");
  await last.evaluate((element) => element.scrollIntoView({ block: "center" }));
  await expect(last).toBeInViewport();
  await expect(page.locator(".reader-footer-place")).toContainText("Page 3 / 3");
  await page.getByRole("button", { name: "Save progress" }).click();
  await expect.poll(() => state.writes.at(-1)?.position).toEqual({ page: 3 });
  await current.evaluate((element) => element.scrollIntoView({ block: "center" }));
  await expect(page.locator(".reader-footer-place")).toContainText("Page 2 / 3");
  await page.locator(".reader-desk").evaluate((desk) => {
    desk.scrollTop = desk.scrollHeight;
  });
  await expect(page.locator(".reader-footer-place")).toContainText("Page 3 / 3");
});

test("Save progress moves the furthest point to the saved place", async ({ page, context }) => {
  const state = await mockReader(context, "pdf");
  state.preferences = { pdf: { mode: "pages", fit: "page" } };
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/read/reader-test");
  const rail = page.locator(".reader-progress-furthest");
  const railWidth = () => rail.evaluate((element) => (element as HTMLElement).style.width);
  await expect(page.locator('.pdf-page[data-page="2"] canvas')).toHaveCount(1, { timeout: 20_000 });
  await expect.poll(railWidth).toBe("66.7%");
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.locator('.pdf-page[data-page="3"]')).toHaveCount(1);
  await page.getByRole("button", { name: "Save progress" }).click();
  await expect.poll(() => state.progress.furthestPosition).toEqual({ page: 3 });
  await expect.poll(railWidth).toBe("100%");
  await page.getByRole("button", { name: "Previous page" }).click();
  await expect(page.locator(".reader-footer-place")).toContainText("Page 2 / 3");
  await expect(page.locator(".reader-furthest-pill")).toBeVisible();
  await page.getByRole("button", { name: "Save progress" }).click();
  await expect.poll(() => state.progress.furthestPosition).toEqual({ page: 2 });
  await expect.poll(railWidth).toBe("66.7%");
  await expect(page.locator(".reader-furthest-pill")).toHaveCount(0);
  await expect(page.locator(".reader-footer-place")).toContainText("Page 2 / 3");
});

test("PDF keeps exact page targets and turns only to available spreads", async ({
  page,
  context,
}) => {
  const state = await mockReader(context, "pdf");
  state.preferences = { pdf: { mode: "pages", pageLayout: "double", fit: "page" } };
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/read/reader-test");
  const footer = page.getByRole("contentinfo");
  const previous = footer.getByRole("button", { name: "Previous page" });
  const next = footer.getByRole("button", { name: "Next page" });
  await expect(page.locator(".pdf-page canvas")).toHaveCount(2, { timeout: 15_000 });
  await expect(footer).toContainText("Page 2 / 3");
  await expect(page.locator(".reader-restoring")).toHaveCount(0);
  await expect(previous).toBeDisabled();
  await page.getByRole("button", { name: "Display settings" }).click();
  const display = page.getByRole("dialog", { name: "Display settings" });
  await expect(display.getByRole("button", { name: "Previous page" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await next.click();
  await expect(footer).toContainText("Page 3 / 3");
  await expect(page.locator(".pdf-page")).toHaveCount(1);
  await expect(next).toBeDisabled();
  await previous.click();
  await expect(footer).toContainText("Page 1 / 3");
  await expect(page.locator(".pdf-page")).toHaveCount(2);
  await page.locator('.pdf-page[data-page="2"] .textLayer').click({ position: { x: 20, y: 20 } });
  await expect(footer).toContainText("Page 2 / 3");
  await page.getByRole("button", { name: "Save progress" }).click();
  await expect.poll(() => state.writes.at(-1)?.position).toEqual({ page: 2 });
  await page.setViewportSize({ width: 375, height: 800 });
  await expect(page.locator(".pdf-page")).toHaveCount(1);
  await expect(page.locator(".pdf-page")).toHaveAttribute("data-page", "2");
  await expect(
    page.locator(".reader-view-controls").getByRole("button", { name: "2 pages" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Open reader tools" }).click();
  await page.getByRole("button", { name: "Display and zoom" }).click();
  await expect(page.getByRole("dialog").getByRole("textbox", { name: "Go to page" })).toBeVisible();
});

test("PDF fullscreen hides controls after a click and restores them without moving the page", async ({
  page,
  context,
}) => {
  const state = await mockReader(context, "pdf");
  state.preferences = { pdf: { mode: "pages", fit: "width" } };
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/read/reader-test");
  const desk = page.locator(".reader-desk");
  await expect(page.locator('.pdf-page[data-page="2"] .textLayer')).toContainText("garden", {
    timeout: 15_000,
  });
  await page.getByRole("button", { name: "Enter fullscreen" }).click();
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true);
  await expect(page.locator(".reader-shell")).toHaveClass(/chrome-hidden/);
  await expect.poll(() => desk.evaluate((el) => el.clientHeight === innerHeight)).toBe(true);
  await page.mouse.move(400, 300);
  await expect(page.locator(".reader-shell")).not.toHaveClass(/chrome-hidden/);
  await expect.poll(() => desk.evaluate((el) => el.clientHeight === innerHeight)).toBe(true);
  await page.evaluate(() => document.exitFullscreen());
  await expect(page.getByRole("button", { name: "Enter fullscreen" })).toBeVisible();
  await desk.evaluate((el) => {
    el.scrollTop = 400;
  });
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.locator('.pdf-page[data-page="3"] .textLayer')).toContainText("garden");
  await expect.poll(() => desk.evaluate((el) => el.scrollTop)).toBe(0);
});

test("EPUB fullscreen follows focus inside the chapter and gives the book the whole viewport", async ({
  page,
  context,
}) => {
  await mockReader(context, "epub");
  await page.addInitScript(() =>
    Object.defineProperty(document, "fullscreenEnabled", { value: false }),
  );
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/read/reader-test");
  const host = page.locator(".epub-host");
  await expect(host).toHaveAttribute("aria-busy", "false", { timeout: 15_000 });
  const chapter = page.frameLocator(".epub-host iframe").locator("p").first();
  await chapter.click();
  await page.keyboard.press("f");
  await expect(page.getByRole("button", { name: "Exit fullscreen" })).toBeVisible();
  await expect(page.locator(".reader-shell")).toHaveClass(/chrome-hidden/);
  await expect.poll(() => host.evaluate((element) => element.clientHeight)).toBe(800);
  await chapter.click();
  await expect(page.locator(".reader-shell")).not.toHaveClass(/chrome-hidden/);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Enter fullscreen" })).toBeVisible();
});

test("EPUB opens, searches, keeps the study panel open and preserves a passage across layouts", async ({
  page,
  context,
}) => {
  const errors: Array<string> = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await mockReader(context, "epub");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/read/reader-test");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(".epub-host")).toHaveAttribute("aria-busy", "false", {
    timeout: 30_000,
  });
  await expect(
    page.frameLocator(".epub-host iframe").getByRole("heading", { name: "The quiet room" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Annotations", exact: true }).click();
  await page.getByRole("tab", { name: /Bookmarks/ }).click();
  await page.getByRole("button", { name: "Return to the garden" }).click();
  await expect(page.getByRole("complementary", { name: "Annotations" })).toBeVisible();
  await expect(
    page.frameLocator(".epub-host iframe").getByRole("heading", { name: "The open window" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close annotations" }).click();
  await page.getByRole("button", { name: "Contents", exact: true }).click();
  await page.getByRole("searchbox", { name: "Search inside the book" }).fill("perspective");
  await expect(page.locator(".reader-search-hit").first()).toBeVisible();
  await page.locator(".reader-search-hit").first().click();
  await page.getByRole("button", { name: "Close contents" }).click();
  await page
    .locator(".reader-view-controls")
    .getByRole("button", { name: "Pages", exact: true })
    .click();
  await expect(page.locator(".epub-host")).toHaveAttribute("aria-busy", "false");
  await expect(page.locator(".reader-footer-place")).toContainText("The open window");
  const firstPassage = page.frameLocator(".epub-host iframe").locator("p").first();
  const beforeTurn = (await firstPassage.boundingBox())!.x;
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect
    .poll(async () => (await firstPassage.boundingBox())!.x)
    .toBeLessThan(beforeTurn - 100);
  await page.screenshot({ path: "test-results/reader-desktop-pages.png" });
  expect(errors).toEqual([]);
});

test("PDF image cover does not disable text search; fit, page input and intentional save work", async ({
  page,
  context,
}) => {
  const errors: Array<string> = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const state = await mockReader(context, "pdf");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/read/reader-test");
  await expect(page.locator('.pdf-page[data-page="2"] .textLayer')).toContainText("garden", {
    timeout: 30_000,
  });
  await expect(page.getByRole("note")).toHaveCount(0);
  await page
    .locator(".reader-view-controls")
    .getByRole("button", { name: "Pages", exact: true })
    .click();
  await page.getByRole("button", { name: "Display settings", exact: true }).click();
  await page.getByRole("button", { name: "Fit page", exact: true }).click();
  const jump = page.getByRole("textbox", { name: "Go to page" });
  await jump.fill("999");
  await jump.press("Enter");
  await expect(page.locator(".reader-footer-place")).toContainText("Page 3 / 3");
  await jump.fill("1");
  await jump.press("Enter");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("note")).toContainText("This page has no selectable text");
  state.failProgress = true;
  await page.getByRole("button", { name: "Save progress", exact: true }).click();
  await expect(page.getByRole("button", { name: "Try again", exact: true })).toBeVisible();
  state.failProgress = false;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect.poll(() => state.progress.currentPosition).toEqual({ page: 1 });
  expect(state.writes.at(-1)?.intentional).toBe(true);
  await page.getByRole("button", { name: "Contents", exact: true }).click();
  await page.getByRole("searchbox").fill("garden");
  await expect(page.locator(".reader-search-hit")).toHaveCount(2);
  await page.locator(".reader-search-hit").first().click();
  await page.screenshot({ path: "test-results/reader-pdf-search.png" });
  expect(errors).toEqual([]);
});

test("PDF Contents page thumbnails jump through normal navigation and auto-save rules", async ({
  page,
  context,
}) => {
  const errors: Array<string> = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const state = await mockReader(context, "pdf");
  state.preferences = { pdf: { mode: "pages", pageLayout: "double", fit: "page" } };
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/read/reader-test");
  const footer = page.locator(".reader-footer-place");
  await expect(page.locator('.pdf-page[data-page="2"] canvas')).toHaveCount(1, { timeout: 20_000 });
  await expect(footer).toContainText("Page 2 / 3");

  await page.getByRole("button", { name: "Contents", exact: true }).click();
  const dock = page.getByRole("complementary", { name: "Contents and search" });
  const pagesTab = dock.getByRole("tab", { name: "Pages" });
  await pagesTab.click();
  await expect(pagesTab).toHaveAttribute("aria-selected", "true");
  const grid = dock.getByRole("list", { name: /^Pages/ });
  const tile = (n: number) => grid.getByRole("button", { name: `Page ${n}`, exact: true });
  await expect(grid.getByRole("button")).toHaveCount(3);
  // Both pages of the 1–2 spread are on screen.
  await expect(tile(1)).toHaveAttribute("aria-current", "page");
  await expect(tile(2)).toHaveAttribute("aria-current", "page");
  await expect(tile(3)).not.toHaveAttribute("aria-current", "page");
  await expect(grid.locator("img")).toHaveCount(3, { timeout: 15_000 });
  await expect
    .poll(() =>
      grid
        .locator("img")
        .first()
        .evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(0);
  await page.screenshot({ path: "test-results/reader-pdf-thumbnails-1280.png" });

  // Forward jump: the reader's own navigation; auto-save raises furthest in Read.
  await tile(3).click();
  await expect(footer).toContainText("Page 3 / 3");
  await expect(page.locator('.pdf-page[data-page="3"]')).toHaveCount(1);
  await expect(tile(3)).toHaveAttribute("aria-current", "page");
  await expect(tile(2)).not.toHaveAttribute("aria-current", "page");
  await expect.poll(() => state.writes.at(-1)?.position, { timeout: 10_000 }).toEqual({ page: 3 });
  expect(state.writes.at(-1)).toMatchObject({ intentional: false, raiseFurthest: true });
  expect(state.progress.furthestPosition).toEqual({ page: 3 });

  // Keyboard: arrows move grid focus only (the page doesn't turn); Enter jumps.
  await tile(3).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(tile(2)).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(tile(1)).toBeFocused();
  await expect(footer).toContainText("Page 3 / 3");
  await page.keyboard.press("Enter");
  await expect(footer).toContainText("Page 1 / 3");
  // Backward jump is an auto-save: continue-here and furthest stay forward-only (D050).
  await expect.poll(() => state.writes.at(-1)?.position, { timeout: 10_000 }).toEqual({ page: 1 });
  expect(state.writes.every((write) => !write.intentional)).toBe(true);
  expect(state.progress.currentPosition).toEqual({ page: 3 });
  expect(state.progress.furthestPosition).toEqual({ page: 3 });

  // Phone: the same grid in the bottom sheet; a jump closes the sheet.
  await page.getByRole("button", { name: "Close contents" }).click();
  await page.setViewportSize({ width: 375, height: 800 });
  await page.getByRole("button", { name: "Open reader tools" }).click();
  await page.getByRole("button", { name: "Contents and search" }).click();
  const sheet = page.getByRole("dialog", { name: "Contents" });
  await expect(sheet.getByRole("tab", { name: "Pages" })).toHaveAttribute("aria-selected", "true");
  const sheetGrid = sheet.getByRole("list", { name: /^Pages/ });
  await expect(sheetGrid.locator("img")).toHaveCount(3, { timeout: 15_000 });
  await expect(sheetGrid.getByRole("button", { name: "Page 1", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  // The tools sheet's closing animation is cancelled when Contents replaces it; that's fine.
  await page.evaluate(() =>
    Promise.all(
      document.getAnimations().map((animation) => animation.finished.catch(() => undefined)),
    ),
  );
  await page.screenshot({ path: "test-results/reader-pdf-thumbnails-375.png" });
  await sheetGrid.getByRole("button", { name: "Page 2", exact: true }).click();
  await expect(sheet).toHaveCount(0);
  await expect(footer).toContainText("Page 2 / 3");
  expect(errors).toEqual([]);
});

for (const theme of ["light", "dark"]) {
  test(`Reader responsive controls and mobile sheets in ${theme}`, async ({ page, context }) => {
    await mockReader(context, "epub");
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    await page.goto("/read/reader-test");
    await expect(page.locator(".epub-host")).toHaveAttribute("aria-busy", "false", {
      timeout: 30_000,
    });
    // The Next dev badge covers the bottom row of the tools sheet in CI.
    await page.addStyleTag({ content: "nextjs-portal { display: none }" });
    for (const width of [375, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(page.getByRole("button", { name: "Save progress", exact: true })).toBeVisible();
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        .toBe(true);
      if (width <= 768) {
        await expect(page.locator(".reader-fab")).toBeVisible();
        await expect(page.getByRole("button", { name: "Annotations", exact: true })).toBeHidden();
        await page.getByRole("button", { name: "Open reader tools" }).click();
        await page.getByRole("button", { name: "Annotations" }).click();
      } else {
        await page.getByRole("button", { name: "Annotations", exact: true }).click();
      }
      await page.getByRole("tab", { name: /Bookmarks/ }).click();
      await page.getByRole("button", { name: "Return to the garden" }).click();
      if (width < 1024) {
        await expect(page.getByRole("dialog")).toHaveCount(0);
      } else {
        await expect(page.getByRole("complementary", { name: "Annotations" })).toBeVisible();
      }
      await page.screenshot({ path: `test-results/reader-${theme}-${width}.png` });
      if (width >= 1024) {
        await page.getByRole("button", { name: "Close annotations" }).click();
      }
    }
    await page.setViewportSize({ width: 375, height: 760 });
    await page.getByRole("button", { name: "Open reader tools" }).click();
    await page.getByRole("button", { name: "Display and zoom" }).click();
    await expect(page.getByRole("group", { name: "Book paper theme" })).toBeVisible();
    await page.getByRole("button", { name: "Night", exact: true }).click();
    await page.screenshot({ path: `test-results/reader-display-${theme}-mobile.png` });
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Open reader tools" }).click();
    await page.getByRole("button", { name: "Switch to Skim" }).click();
    await expect(page.locator(".reader-footer-mode")).toContainText("Skim");
  });
}

test("Passage note retry preserves the draft and links one highlight", async ({
  page,
  context,
}) => {
  const state = await mockReader(context, "epub");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/read/reader-test");
  await expect(page.locator(".epub-host")).toHaveAttribute("aria-busy", "false", {
    timeout: 30_000,
  });
  await page
    .frameLocator(".epub-host iframe")
    .locator("p")
    .first()
    .evaluate((element) => {
      const range = element.ownerDocument.createRange();
      range.selectNodeContents(element);
      const selection = element.ownerDocument.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
    });
  await page
    .getByRole("toolbar", { name: "Text selection actions" })
    .getByRole("button", { name: "Note", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Note", exact: true })
    .fill("Keep this thought beside the passage.");
  state.failNotes = true;
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByRole("alert")).toContainText("Your draft is kept");
  await expect(page.getByRole("textbox", { name: "Note", exact: true })).toHaveValue(
    "Keep this thought beside the passage.",
  );
  state.failNotes = false;
  await page.getByRole("dialog").getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(state.highlights).toHaveLength(1);
  expect(state.notes[0]?.highlightId).toBe(state.highlights[0]?.id);
  await expect(page.getByText("Passage note", { exact: true })).toBeVisible();
});

test("PDF responsive fits, Skim progress and per-book display restore", async ({
  page,
  context,
}) => {
  const state = await mockReader(context, "pdf");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/read/reader-test");
  await expect(page.locator(".reader-footer-place")).toContainText("Page 2 / 3");
  await expect(page.locator(".reader-restoring")).toHaveCount(0);
  await page.getByRole("button", { name: "Skim", exact: true }).click();
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(page.locator(".reader-footer-place")).toContainText("Page 3 / 3");
  expect(
    await page.locator(".reader-progress-furthest").evaluate((element) => element.style.width),
  ).toBe("66.7%");
  await page
    .locator(".reader-view-controls")
    .getByRole("button", { name: "Pages", exact: true })
    .click();
  await page.getByRole("button", { name: "Display settings", exact: true }).click();
  await page.getByRole("button", { name: "Fit page", exact: true }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Switch to dark mode", exact: true }).click();
  await expect(page.locator(".reader-shell")).toHaveAttribute("data-reader-theme", "dark");
  await expect.poll(() => state.settingsPuts.length).toBeGreaterThan(0);
  await page.reload();
  await expect(page.locator('[data-pdf-mode="pages"]')).toBeVisible();
  await expect(page.locator(".reader-shell")).toHaveAttribute("data-reader-theme", "dark");
  await expect(page.locator(".pdf-page-dark")).toBeVisible();
  await expect(page.locator(".pdf-page-dark canvas")).toHaveCSS("filter", "none");
  for (const theme of ["light", "dark"]) {
    await page.evaluate(
      (value) => document.documentElement.classList.toggle("dark", value === "dark"),
      theme,
    );
    for (const width of [375, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect
        .poll(() =>
          page.locator(".pdf-page").evaluate((element) => {
            const box = element.getBoundingClientRect();
            return box.width > 0 && box.left >= 0 && box.right <= innerWidth + 1;
          }),
        )
        .toBe(true);
      await page.screenshot({ path: `test-results/reader-pdf-${theme}-${width}.png` });
    }
  }
});

test("EPUB renders two visible columns and restores the spread after narrowing", async ({
  page,
  context,
}) => {
  await mockReader(context, "epub");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/read/reader-test");
  const host = page.locator(".epub-host");
  const view = page.locator(".reader-view-controls");
  await expect(host).toHaveAttribute("aria-busy", "false", { timeout: 30_000 });
  await view.getByRole("button", { name: "Pages", exact: true }).click();
  const spread = view.getByRole("button", { name: "2 pages", exact: true });
  const columns = () =>
    host.evaluate((container) => {
      const frame = container.querySelector("iframe");
      const body = frame?.contentDocument?.body;
      if (!frame || !body) {
        return 0;
      }
      const bounds = container.getBoundingClientRect();
      const frameX = frame.getBoundingClientRect().left;
      const starts = [...body.querySelectorAll("p")].flatMap((paragraph) =>
        [...paragraph.getClientRects()].map((rect) => Math.round(frameX + rect.left)),
      );
      return new Set(starts.filter((left) => left >= bounds.left && left < bounds.right)).size;
    });
  await expect.poll(columns).toBe(1);
  await spread.click();
  await expect.poll(columns).toBe(2);
  await page.setViewportSize({ width: 850, height: 900 });
  await expect(spread).toBeDisabled();
  await expect.poll(columns).toBe(1);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(spread).toHaveAttribute("aria-pressed", "true");
  await expect.poll(columns).toBe(2);
});

const pdfPages = { pdf: { mode: "pages", fit: "page" } };
const openPdfPage = (page: Page, number: number) =>
  expect(page.locator(`.pdf-page[data-page="${number}"] canvas`)).toHaveCount(1, {
    timeout: 30_000,
  });

test("Leaving inside the save delay keeps the place, and the book opens again", async ({
  page,
  context,
}) => {
  const state = await mockReader(context, "pdf");
  state.preferences = pdfPages;
  await page.goto("/read/reader-test");
  await openPdfPage(page, 2);
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(page.locator(".reader-footer-place")).toContainText("Page 3 / 3");
  await page.getByRole("link", { name: "Back to Library" }).click();
  await expect.poll(() => state.progress.currentPosition).toEqual({ page: 3 });
  await expect(page).toHaveURL(/\/library/, { timeout: 30_000 });
  // Next keeps the closed reader in the document; it must have let go of the book.
  await expect(page.locator(".pdf-page")).toHaveCount(0);
  await page.goBack();
  await openPdfPage(page, 3);
});

test("An unsaved place survives a reload while saving is down", async ({ page, context }) => {
  const state = await mockReader(context, "pdf");
  state.preferences = pdfPages;
  state.failProgress = true;
  await page.goto("/read/reader-test");
  await openPdfPage(page, 2);
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(page.getByRole("button", { name: "Try again", exact: true })).toBeVisible({
    timeout: 10_000,
  });
  state.failProgress = false;
  await page.reload();
  await openPdfPage(page, 3);
  await expect.poll(() => state.progress.currentPosition).toEqual({ page: 3 });
});

test("Signed out while reading: sign-in link and kept note", async ({ page, context }) => {
  const state = await mockReader(context, "pdf");
  state.preferences = pdfPages;
  await page.goto("/read/reader-test");
  await openPdfPage(page, 2);
  await page.getByRole("button", { name: "More reading actions" }).click();
  await page.getByRole("menuitem", { name: "Add note here" }).click();
  const note = page.getByRole("textbox", { name: "Note", exact: true });
  await note.fill("Ask about the garden.");
  state.signedOut = true;
  await page.getByRole("button", { name: "Save note" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("alert")).toContainText("You've been signed out");
  await expect(dialog.getByRole("link", { name: "Sign in" })).toHaveAttribute(
    "href",
    "/sign-in?next=%2Fread%2Freader-test",
  );
  await expect(page.locator(".reader-banner-slot")).toContainText("You've been signed out");
  state.signedOut = false;
  await page.reload();
  await expect(note).toHaveValue("Ask about the garden.", { timeout: 30_000 });
  await page.getByRole("button", { name: "Save note" }).click();
  await expect.poll(() => state.notes.length).toBe(1);
});

test("Arrow keys keep turning pages after Next page is clicked", async ({ page, context }) => {
  const state = await mockReader(context, "pdf");
  state.preferences = pdfPages;
  await page.goto("/read/reader-test");
  await openPdfPage(page, 2);
  const place = page.locator(".reader-footer-place");
  await page.getByRole("button", { name: "Previous page", exact: true }).click();
  await expect(place).toContainText("Page 1 / 3");
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(place).toContainText("Page 2 / 3");
  await page.keyboard.press("ArrowRight");
  await expect(place).toContainText("Page 3 / 3");
});

test("A download can be cancelled and tried again", async ({ page, context }) => {
  const state = await mockReader(context, "pdf");
  state.stallFile = true;
  await page.goto("/read/reader-test");
  // The book's details arrive after the page is interactive.
  await expect(page.getByText("Downloading the book and your place.")).toBeVisible({
    timeout: 30_000,
  });
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("heading", { name: "Download cancelled" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to library", exact: true })).toBeVisible();
  state.stallFile = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await openPdfPage(page, 2);
});

test("Another device's newer place is offered and followed", async ({ page, context }) => {
  const state = await mockReader(context, "pdf");
  state.preferences = pdfPages;
  state.syncRow = {
    bookId: "reader-test",
    currentPosition: { page: 3 },
    furthestPosition: { page: 3 },
    percentComplete: 100,
    lastDeviceId: "phone",
    lastDeviceLabel: "Phone",
    syncVersion: 7,
    updatedAt: "2026-12-11T00:00:00Z",
  };
  await page.goto("/read/reader-test");
  const banner = page.getByRole("region", { name: "Newer progress from another device" });
  await expect(banner).toContainText("Newer progress on Phone: Page 3", { timeout: 30_000 });
  await openPdfPage(page, 2);
  await banner.getByRole("button", { name: "Move there" }).click();
  await expect(page.locator(".reader-footer-place")).toContainText("Page 3 / 3");
  await expect(banner).toHaveCount(0);
});

for (const format of ["pdf", "epub"] as const) {
  test(`Only the ${format} engine is downloaded, and its highlights open an editor`, async ({
    page,
    context,
  }) => {
    const state = await mockReader(context, format);
    if (format === "pdf") {
      state.highlights.push({
        id: "h1",
        color: "yellow",
        textSnapshot: "The garden",
        position: { page: 2, rects: [{ x: 0.1, y: 0.13, w: 0.4, h: 0.03 }] },
      });
    }
    // By content: production file names say nothing
    const scripts: Array<Promise<string>> = [];
    page.on("response", (response) => {
      if (response.request().resourceType() === "script") {
        scripts.push(response.text().catch(() => ""));
      }
    });
    await page.goto("/read/reader-test");
    await expect(page.locator(format === "pdf" ? ".pdf-page canvas" : ".epub-host iframe").first())
      .toBeVisible({ timeout: 30_000 });
    await expect(page.locator(".reader-restoring")).toHaveCount(0, { timeout: 30_000 });
    const code = (await Promise.all(scripts)).join("\n");
    expect(code.includes("GlobalWorkerOptions")).toBe(format === "pdf");
    expect(code.includes("META-INF/container.xml")).toBe(format === "epub");
    if (format === "pdf") {
      const sheet = (await page.locator('.pdf-page[data-page="2"]').boundingBox())!;
      await page.mouse.click(sheet.x + sheet.width * 0.3, sheet.y + sheet.height * 0.145);
      const editor = page.getByRole("toolbar", { name: "Highlight actions" });
      await editor.getByRole("button", { name: "Use green" }).click();
      await expect.poll(() => state.highlights[0]?.color).toBe("green");
      await editor.getByRole("button", { name: "Remove" }).click();
      await expect(editor).toHaveCount(0);
      await page.getByRole("button", { name: "Undo" }).click();
      await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
      expect(state.deletes).toEqual([]);
    }
  });
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 760 }, hasTouch: true, isMobile: true });

  test("bookmarks stay out of the way and a delete can be undone", async ({ page, context }) => {
    const state = await mockReader(context, "pdf");
    await page.goto("/read/reader-test");
    await expect(page.locator(".pdf-page canvas").first()).toBeVisible({ timeout: 30_000 });
    await expect(page.locator(".reader-restoring")).toHaveCount(0);
    const tools = page.getByRole("button", { name: "Open reader tools" });
    await tools.tap();
    await page.getByRole("button", { name: "Bookmark here" }).tap();
    await expect(page.getByText("Bookmarked Page 2")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await tools.tap();
    await page.getByRole("button", { name: "Annotations" }).tap();
    await page.getByRole("tab", { name: /Bookmarks/ }).tap();
    const saved = page.getByRole("button", { name: "Return to the garden" });
    await page.getByRole("button", { name: "Delete bookmark at Page 3" }).tap();
    await expect(saved).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).tap();
    await expect(saved).toBeVisible();
    expect(state.deletes).toEqual([]);
  });

  test("one tools sheet, full annotation tabs and a low display sheet", async ({ page, context }) => {
    await mockReader(context, "pdf");
    await page.goto("/read/reader-test");
    await expect(page.locator(".pdf-page canvas").first()).toBeVisible({ timeout: 30_000 });
    await expect(page.locator(".reader-restoring")).toHaveCount(0);
    // A single menu on phones: the top bar's ⋯ menu is gone.
    await expect(page.getByRole("button", { name: "More reading actions" })).toBeHidden();
    await page.getByRole("button", { name: "Open reader tools" }).tap();
    const sheet = page.getByRole("dialog", { name: "Reader tools" });
    for (const group of ["Find your way", "View", "This place"]) {
      await expect(sheet.getByRole("region", { name: group })).toBeVisible();
    }
    // Save stays in the top bar only.
    await expect(sheet.getByRole("button", { name: /Save progress/ })).toHaveCount(0);
    await sheet.getByRole("button", { name: "Annotations" }).tap();

    const tabs = page.getByRole("tab");
    await expect(tabs).toHaveCount(3);
    const width = page.viewportSize()!.width;
    for (const tab of await tabs.all()) {
      const fits = await tab.evaluate(
        (el) => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth,
      );
      expect(fits).toBe(true);
      expect((await tab.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    expect((await page.getByRole("dialog").boundingBox())!.width).toBeGreaterThanOrEqual(width - 1);
    await page.keyboard.press("Escape");

    // The zoom button opens a low Display sheet with no keyboard tips, page still in view.
    await page.getByRole("button", { name: /^Zoom \d+%/ }).tap();
    const display = page.getByRole("dialog", { name: "Display" });
    await expect(display.getByRole("button", { name: "Fit page" })).toBeVisible();
    const box = (await display.boundingBox())!;
    expect(box.height).toBeLessThanOrEqual(page.viewportSize()!.height * 0.55);
    await expect(display.getByText(/PageUp/)).toBeHidden();
    const shown = display.getByText(/^\d+%$/);
    const before = await shown.innerText();
    await display.getByRole("button", { name: "Increase zoom" }).tap();
    await expect(shown).not.toHaveText(before);
  });

  test("pinching zooms the book, not the screen", async ({ page, context, browserName }) => {
    test.skip(browserName !== "chromium", "Multi-touch is sent through Chromium's DevTools protocol");
    await mockReader(context, "pdf");
    await page.goto("/read/reader-test");
    await expect(page.locator(".pdf-page canvas").first()).toBeVisible({ timeout: 30_000 });
    await expect(page.locator(".reader-restoring")).toHaveCount(0);
    const zoom = page.getByRole("button", { name: /^Zoom \d+%/ });
    const before = Number(/(\d+)%/.exec((await zoom.getAttribute("aria-label"))!)![1]);
    const cdp = await context.newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", spread: number) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints:
          type === "touchEnd"
            ? []
            : [
                { x: 187 - spread, y: 300, id: 1 },
                { x: 187 + spread, y: 300, id: 2 },
              ],
      });
    await touch("touchStart", 40);
    for (const spread of [55, 70, 85, 100]) {
      await touch("touchMove", spread);
    }
    await touch("touchEnd", 0);
    await expect
      .poll(async () => Number(/(\d+)%/.exec((await zoom.getAttribute("aria-label"))!)![1]))
      .toBeGreaterThan(before * 2);
    // The screen itself didn't zoom.
    expect(await page.evaluate(() => window.visualViewport?.scale ?? 1)).toBe(1);
  });

  test("fullscreen always shows a way out", async ({ page, context }) => {
    await mockReader(context, "epub");
    await page.addInitScript(() =>
      Object.defineProperty(document, "fullscreenEnabled", { value: false }),
    );
    await page.goto("/read/reader-test");
    await expect(page.locator(".epub-host")).toHaveAttribute("aria-busy", "false", {
      timeout: 30_000,
    });
    // The dev server's badge sits on top of the bottom bar.
    await page.addStyleTag({ content: "nextjs-portal { display: none }" });
    await page.getByRole("button", { name: "Enter fullscreen" }).tap();
    await expect(page.locator(".reader-shell")).toHaveClass(/chrome-hidden/);
    await page.getByRole("button", { name: "Leave fullscreen" }).tap();
    await expect(page.locator(".reader-shell")).not.toHaveClass(/is-fullscreen/);
  });

  for (const width of [320, 375]) {
    test(`reader buttons are at least 44px at ${width}px`, async ({ page, context }) => {
      const state = await mockReader(context, "pdf");
      state.preferences = pdfPages;
      await page.goto("/read/reader-test");
      // After loading: Firefox can't resize an empty tab
      await page.setViewportSize({ width, height: 700 });
      await openPdfPage(page, 2);
      const small = await page
        .locator(".reader-topbar :is(button, a), .reader-bottom-chrome button, .reader-fab")
        .evaluateAll((elements) =>
          elements
            .map((element) => ({
              name: element.getAttribute("aria-label") ?? element.textContent,
              box: element.getBoundingClientRect(),
            }))
            .filter(({ box }) => box.width > 0)
            .filter(
              ({ box }) =>
                box.width < 44 || box.height < 44 || box.left < 0 || box.right > innerWidth,
            )
            .map(({ name, box }) => `${name} ${box.width}x${box.height} at ${box.left}`),
        );
      expect(small).toEqual([]);
      await page.getByRole("button", { name: "Open reader tools" }).tap();
      await page.getByRole("button", { name: "Display and zoom" }).tap();
      const box = await page.getByRole("dialog").getByRole("checkbox").boundingBox();
      expect(Math.abs(box!.width - box!.height)).toBeLessThan(0.5);
    });
  }
});

/** Longer than the save delay, so a save that was going to happen has happened. */
const PAST_SAVE_DELAY = 4000;

test.describe("back to where I was", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
  });

  /** A 40-page PDF open at page 2, with the Contents page grid showing. */
  async function openLongPdf(page: Page, context: BrowserContext) {
    const state = await mockReader(context, "pdf", { pdfPages: 40 });
    state.preferences = pdfPages;
    await page.goto("/read/reader-test");
    await openPdfPage(page, 2);
    await expect(page.locator(".reader-restoring")).toHaveCount(0);
    await page.getByRole("button", { name: "Contents", exact: true }).click();
    return state;
  }
  const tile = (page: Page, number: number) =>
    page
      .getByRole("list", { name: /^Pages/ })
      .getByRole("button", { name: `Page ${number}`, exact: true });
  const place = (page: Page) => page.locator(".reader-footer-place");
  const next = (page: Page) => page.getByRole("button", { name: "Next page", exact: true });

  test("PDF: a jump saves nothing, and the button returns", async ({ page, context }) => {
    const state = await openLongPdf(page, context);
    await tile(page, 9).click();
    await expect(place(page)).toContainText("Page 9 / 40");
    const back = page.getByRole("button", { name: "Back to page 2", exact: true });
    await expect(back).toBeVisible();
    await expect(page.locator(".reader-save-text")).toHaveText("Saving paused");
    await page.waitForTimeout(PAST_SAVE_DELAY);
    expect(state.writes).toEqual([]);

    await back.click();
    await expect(place(page)).toContainText("Page 2 / 40");
    await expect(back).toHaveCount(0);
    await expect(page.locator(".reader-save-text")).toHaveText("");
    // Reading on from here saves as usual, and never the page that was only looked at.
    await next(page).click();
    await expect.poll(() => state.writes.length, { timeout: 10_000 }).toBeGreaterThan(0);
    expect(state.writes.map((write) => write.position)).toEqual([{ page: 3 }]);
  });

  test("PDF: three page turns settle in, and closing it does too", async ({ page, context }) => {
    const state = await openLongPdf(page, context);
    const back = page.getByRole("button", { name: /^Back to page/ });
    await tile(page, 9).click();
    await expect(back).toBeVisible();
    for (const number of [10, 11]) {
      await next(page).click();
      await expect(place(page)).toContainText(`Page ${number} / 40`);
    }
    await expect(back).toBeVisible();
    await next(page).click();
    await expect(back).toHaveCount(0);
    await expect
      .poll(() => state.progress.currentPosition, { timeout: 10_000 })
      .toEqual({ page: 12 });
    expect(state.writes.at(-1)).toMatchObject({ intentional: false, raiseFurthest: true });

    await page.getByRole("button", { name: "Display settings", exact: true }).click();
    const pageBox = page.getByRole("textbox", { name: "Go to page" });
    await pageBox.fill("30");
    await pageBox.press("Enter");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Back to page 12", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Stay here" }).click();
    await expect(back).toHaveCount(0);
    await expect
      .poll(() => state.progress.currentPosition, { timeout: 10_000 })
      .toEqual({ page: 30 });
  });

  test("PDF: Save progress keeps the new place", async ({ page, context }) => {
    const state = await openLongPdf(page, context);
    await tile(page, 9).click();
    const back = page.getByRole("button", { name: /^Back to page/ });
    await expect(back).toBeVisible();
    await page.getByRole("button", { name: "Save progress" }).click();
    await expect(back).toHaveCount(0);
    await expect.poll(() => state.progress.currentPosition).toEqual({ page: 9 });
    expect(state.progress.furthestPosition).toEqual({ page: 9 });
    expect(state.writes).toMatchObject([{ intentional: true }]);
  });

  test("PDF: closing the book while looking around reopens the old place", async ({
    page,
    context,
  }) => {
    const state = await openLongPdf(page, context);
    await tile(page, 9).click();
    await expect(page.getByRole("button", { name: "Back to page 2", exact: true })).toBeVisible();
    await page.reload();
    await openPdfPage(page, 2);
    await page.getByRole("button", { name: "Contents", exact: true }).click();
    await tile(page, 9).click();
    await expect(page.getByRole("button", { name: "Back to page 2", exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Back to Library" }).click();
    await expect(page).toHaveURL(/\/library/, { timeout: 30_000 });
    expect(state.writes).toEqual([]);
  });

  test("PDF: Skim takes over the way back", async ({ page, context }) => {
    await openLongPdf(page, context);
    await tile(page, 9).click();
    const back = page.getByRole("button", { name: /^Back to page/ });
    await expect(back).toBeVisible();
    // From page 9, page 4 is another big jump; in Skim it must not bring the button back.
    await page.getByRole("button", { name: "Skim", exact: true }).click();
    await expect(back).toHaveCount(0);
    await tile(page, 4).click();
    await expect(place(page)).toContainText("Page 4 / 40");
    await expect(back).toHaveCount(0);
    await page.getByRole("button", { name: "Read", exact: true }).click();
    await expect(place(page)).toContainText("Page 2 / 40");
  });

  test("EPUB: chapters, bookmarks, turns, saving and reopening", async ({ page, context }) => {
    const state = await mockReader(context, "epub");
    const opened = () =>
      expect(page.locator(".epub-host")).toHaveAttribute("aria-busy", "false", { timeout: 30_000 });
    const chapter = (name: string) =>
      page.getByRole("navigation", { name: "Book contents" }).getByRole("button", { name });
    const back = page.getByRole("button", { name: "Back to The quiet room", exact: true });
    await page.goto("/read/reader-test");
    await opened();
    await page.getByRole("button", { name: "Contents", exact: true }).click();
    await chapter("The open window").click();
    await expect(place(page)).toContainText("The open window");
    await expect(back).toBeVisible();
    await page.waitForTimeout(PAST_SAVE_DELAY);
    expect(state.writes).toEqual([]);
    await back.click();
    await expect(place(page)).toContainText("The quiet room");
    await expect(back).toHaveCount(0);

    // Closing while the button shows: the old place opens again.
    await page.getByRole("button", { name: "Annotations", exact: true }).click();
    await page.getByRole("tab", { name: /Bookmarks/ }).click();
    await page.getByRole("button", { name: "Return to the garden" }).click();
    await expect(place(page)).toContainText("The open window");
    await expect(back).toBeVisible();
    await page.reload();
    await opened();
    await expect(place(page)).toContainText("The quiet room");
    expect(state.writes.filter(({ position }) => "spineIndex" in position && position.spineIndex))
      .toEqual([]);

    // Three page turns where they landed: saving goes on from there.
    await page
      .locator(".reader-view-controls")
      .getByRole("button", { name: "Pages", exact: true })
      .click();
    await expect(next(page)).toBeVisible();
    await opened();
    await page.getByRole("button", { name: "Contents", exact: true }).click();
    await chapter("The open window").click();
    await expect(back).toBeVisible();
    for (let turn = 1; turn <= 3; turn++) {
      const before = await place(page).innerText();
      await expect(back).toBeVisible();
      await next(page).click();
      await expect(place(page)).not.toHaveText(before);
    }
    await expect(back).toHaveCount(0);
    await expect
      .poll(() => state.progress.currentPosition, { timeout: 10_000 })
      .toMatchObject({ spineIndex: 1 });
  });

  test("EPUB: Save progress works while the button shows", async ({ page, context }) => {
    const state = await mockReader(context, "epub");
    await page.goto("/read/reader-test");
    await expect(page.locator(".epub-host")).toHaveAttribute("aria-busy", "false", {
      timeout: 30_000,
    });
    await page.getByRole("button", { name: "Contents", exact: true }).click();
    await page.getByRole("button", { name: "The open window" }).click();
    const back = page.getByRole("button", { name: "Back to The quiet room", exact: true });
    await expect(back).toBeVisible();
    await page.getByRole("button", { name: "Save progress" }).click();
    await expect(back).toHaveCount(0);
    await expect
      .poll(() => state.writes)
      .toMatchObject([{ intentional: true, position: { spineIndex: 1 } }]);
  });

  test("on a phone it sits beside the tools button with full-size targets", async ({
    page,
    context,
  }) => {
    const state = await mockReader(context, "pdf", { pdfPages: 40 });
    state.preferences = pdfPages;
    await page.goto("/read/reader-test");
    await openPdfPage(page, 2);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.addStyleTag({ content: "nextjs-portal { display: none }" });
    await page.getByRole("button", { name: "Open reader tools" }).click();
    await page.getByRole("button", { name: "Contents and search" }).click();
    await tile(page, 9).click();
    const back = page.getByRole("button", { name: "Back to page 2", exact: true });
    await expect(back).toBeVisible();
    const pill = (await page.locator(".reader-return").boundingBox())!;
    const tools = (await page.getByRole("button", { name: "Open reader tools" }).boundingBox())!;
    const bar = (await page.locator(".reader-bottom-chrome").boundingBox())!;
    expect(pill.x + pill.width).toBeLessThanOrEqual(tools.x);
    expect(pill.y + pill.height).toBeLessThanOrEqual(bar.y);
    for (const button of [back, page.getByRole("button", { name: "Stay here" })]) {
      const box = (await button.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    }
    await back.click();
    await expect(place(page)).toContainText("Page 2 / 40");
  });
});
