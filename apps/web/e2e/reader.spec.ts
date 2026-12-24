import { expect, test } from "@playwright/test";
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
  await page.getByRole("menuitem", { name: "Display settings" }).click();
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
  await page.getByRole("menuitem", { name: "Contents and search" }).click();
  const sheet = page.getByRole("dialog", { name: "Contents" });
  await expect(sheet.getByRole("tab", { name: "Pages" })).toHaveAttribute("aria-selected", "true");
  const sheetGrid = sheet.getByRole("list", { name: /^Pages/ });
  await expect(sheetGrid.locator("img")).toHaveCount(3, { timeout: 15_000 });
  await expect(sheetGrid.getByRole("button", { name: "Page 1", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((animation) => animation.finished)),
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
        await page.getByRole("menuitem", { name: "Annotations" }).click();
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
    await page.getByRole("menuitem", { name: "Display settings" }).click();
    await expect(page.getByRole("group", { name: "Book paper theme" })).toBeVisible();
    await page.getByRole("button", { name: "Night", exact: true }).click();
    await page.screenshot({ path: `test-results/reader-display-${theme}-mobile.png` });
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Open reader tools" }).click();
    await page.getByRole("menuitem", { name: "Switch to Skim" }).click();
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
