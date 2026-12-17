import { expect, test } from "@playwright/test";
import { mockReader } from "./reader-fixtures";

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
  await page.getByRole("button", { name: "Display settings", exact: true }).click();
  await page
    .getByRole("group", { name: "EPUB layout", exact: true })
    .getByRole("button", { name: "Pages", exact: true })
    .click();
  await page.keyboard.press("Escape");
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
  await page.getByRole("button", { name: "Display settings", exact: true }).click();
  await page
    .getByRole("group", { name: "PDF layout", exact: true })
    .getByRole("button", { name: "Pages", exact: true })
    .click();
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
  await expect(page.getByRole("button", { name: "Retry", exact: true })).toBeVisible();
  state.failProgress = false;
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect.poll(() => state.progress.currentPosition).toEqual({ page: 1 });
  expect(state.writes.at(-1)?.intentional).toBe(true);
  await page.getByRole("button", { name: "Contents", exact: true }).click();
  await page.getByRole("searchbox").fill("garden");
  await expect(page.locator(".reader-search-hit")).toHaveCount(2);
  await page.locator(".reader-search-hit").first().click();
  await page.screenshot({ path: "test-results/reader-pdf-search.png" });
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
      await page.getByRole("button", { name: "Annotations", exact: true }).click();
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
  await page.getByRole("dialog").getByRole("button", { name: "Retry" }).click();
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
  await page.getByRole("button", { name: "Display settings", exact: true }).click();
  await page
    .getByRole("group", { name: "PDF layout", exact: true })
    .getByRole("button", { name: "Pages", exact: true })
    .click();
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

test("EPUB renders two visible columns and restores the spread after narrowing", async ({ page, context }) => {
  await mockReader(context, "epub");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/read/reader-test");
  const host = page.locator(".epub-host");
  const view = page.locator(".reader-view-controls");
  await expect(host).toHaveAttribute("aria-busy", "false", { timeout: 30_000 });
  await view.getByRole("button", { name: "Pages", exact: true }).click();
  const spread = view.getByRole("button", { name: "2 pages", exact: true });
  const columns = () => host.evaluate((container) => {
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
