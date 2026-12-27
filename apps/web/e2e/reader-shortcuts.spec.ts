import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { mockReader } from "./reader-fixtures";

/** Reader keyboard shortcuts (D127) with only the API mocked. */
// Each test opens a real book in the dev server; a cold first compile can take a while.
test.describe.configure({ timeout: 60_000 });

async function openBook(page: Page, format: "epub" | "pdf") {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/read/reader-test");
  if (format === "epub") {
    await expect(page.locator(".epub-host")).toHaveAttribute("aria-busy", "false", {
      timeout: 30_000,
    });
  } else {
    await expect(page.locator('.pdf-page[data-page="2"] .textLayer')).toContainText("garden", {
      timeout: 30_000,
    });
  }
  await expect(page.locator(".reader-restoring")).toHaveCount(0, { timeout: 30_000 });
  // The Next dev badge can sit over the bottom-left controls.
  await page.addStyleTag({ content: "nextjs-portal { display: none }" });
}

/** Text to select: an EPUB paragraph inside the chapter iframe, or a PDF text-layer line. */
function passage(page: Page, format: "epub" | "pdf", index: number): Locator {
  return format === "epub"
    ? page.frameLocator(".epub-host iframe").locator("p").nth(index)
    : page.locator('.pdf-page[data-page="2"] .textLayer span').nth(index);
}

async function select(page: Page, format: "epub" | "pdf", index: number) {
  const target = passage(page, format, index);
  if (format === "epub") {
    // Focus inside the chapter, so keys travel the iframe's forwarding path.
    await target.click();
  }
  await target.evaluate((element) => {
    const range = element.ownerDocument.createRange();
    range.selectNodeContents(element);
    const selection = element.ownerDocument.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
  });
  await expect(page.getByRole("toolbar", { name: "Text selection actions" })).toBeVisible();
}

for (const format of ["epub", "pdf"] as const) {
  test.describe(`${format} reader shortcuts`, () => {
    test("H highlights the selection in the last colour used", async ({ page, context }) => {
      const state = await mockReader(context, format);
      await openBook(page, format);

      // No selection: a hint, nothing saved.
      await page.keyboard.press("h");
      await expect(page.getByText("Select some text first, then press H")).toBeVisible();
      expect(state.highlights).toHaveLength(0);

      await select(page, format, 0);
      await page.keyboard.press("h");
      await expect.poll(() => state.highlights.length).toBe(1);
      expect(state.highlights[0]?.color).toBe("yellow");
      await expect(page.getByText("Highlight saved")).toBeVisible();
      await expect(page.getByRole("toolbar", { name: "Text selection actions" })).toHaveCount(0);

      // Picking green on the toolbar makes green the colour H uses next.
      await select(page, format, 1);
      await page
        .getByRole("toolbar", { name: "Text selection actions" })
        .getByRole("button", { name: "Highlight in green" })
        .click();
      await expect.poll(() => state.highlights.length).toBe(2);
      await select(page, format, 2);
      await page.keyboard.press("H");
      await expect.poll(() => state.highlights.length).toBe(3);
      expect(state.highlights[2]?.color).toBe("green");
    });

    test("B bookmarks this place, / opens search, ? lists the keys", async ({ page, context }) => {
      const state = await mockReader(context, format);
      await openBook(page, format);

      await page.keyboard.press("b");
      await expect.poll(() => state.bookmarks.length).toBe(2);
      await expect(page.getByText(/^Bookmarked /)).toBeVisible();
      // Held with Ctrl, B is the browser's, not ours.
      await page.keyboard.press("Control+b");
      await page.waitForTimeout(300);
      expect(state.bookmarks).toHaveLength(2);

      await page.keyboard.press("/");
      const search = page.getByRole("searchbox", { name: "Search inside the book" });
      await expect(search).toBeFocused();
      // Typing in the search box never triggers a shortcut.
      await page.keyboard.type("bh");
      await expect(search).toHaveValue("bh");
      await page.waitForTimeout(300);
      expect(state.bookmarks).toHaveLength(2);
      await search.fill("");

      // Back in the book, / focuses the open search box again.
      await page.locator("#reading-stage").focus();
      await page.keyboard.press("/");
      await expect(search).toBeFocused();
      await page.locator("#reading-stage").focus();

      await page.keyboard.press("?");
      const list = page.getByRole("dialog", { name: "Keyboard shortcuts" });
      await expect(list).toBeVisible();
      await expect(list.getByText("Bookmark this place")).toBeVisible();
      await expect(list.locator("kbd", { hasText: "H" }).first()).toBeVisible();
      // Keys wait while the list is open.
      await page.keyboard.press("b");
      await page.waitForTimeout(300);
      expect(state.bookmarks).toHaveLength(2);
      await page.keyboard.press("Escape");
      await expect(list).toHaveCount(0);
    });

    test("typing h or b in the note box neither highlights nor bookmarks", async ({
      page,
      context,
    }) => {
      const state = await mockReader(context, format);
      await openBook(page, format);
      await select(page, format, 0);
      await page.keyboard.press("n");
      const note = page.getByRole("textbox", { name: "Note", exact: true });
      await expect(note).toBeFocused();
      await expect(page.getByRole("dialog", { name: "Add note to passage" })).toBeVisible();
      await page.keyboard.type("hb/?");
      await expect(note).toHaveValue("hb/?");
      await page.waitForTimeout(300);
      expect(state.highlights).toHaveLength(0);
      expect(state.bookmarks).toHaveLength(1);
      await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toHaveCount(0);
      await page.getByRole("button", { name: "Save note" }).click();
      await expect.poll(() => state.notes.length).toBe(1);
      // Saving a passage note links one highlight, exactly as the toolbar's Note does.
      expect(state.highlights).toHaveLength(1);
    });
  });
}

for (const theme of ["light", "dark"]) {
  test(`the shortcut list opens from the Display panel and gives focus back in ${theme}`, async ({
    page,
    context,
  }) => {
    await mockReader(context, "epub");
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    await openBook(page, "epub");
    if (theme === "dark") {
      // The reader's chrome follows the book's own theme, not the app's.
      await page.getByRole("button", { name: "Switch to dark mode" }).click();
    }
    const trigger = page.getByRole("button", { name: "Display settings" });
    await trigger.click();
    const tips = page.locator(".reader-display-menu .reader-key-tips");
    await expect(tips).toBeVisible();
    await tips.screenshot({ path: `test-results/reader-key-tips-${theme}.png` });
    await page.getByRole("button", { name: "All keyboard shortcuts" }).click();
    const list = page.getByRole("dialog", { name: "Keyboard shortcuts" });
    await expect(list).toBeVisible();
    await expect(page.locator(".reader-display-menu")).toHaveCount(0);
    await expect(list).not.toHaveAttribute("data-state", "closed");
    await page.waitForTimeout(300); // let the fade-in finish before the screenshot
    await page.screenshot({ path: `test-results/reader-shortcuts-${theme}.png` });
    await page.keyboard.press("Escape");
    await expect(list).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });
}
