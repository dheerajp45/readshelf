import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { mockReader } from "./reader-fixtures";

// D128: "Easy read" and "Dyslexia friendly" book fonts, self-hosted and shown in their own typeface.
const FONTS = [
  { value: "atkinson", label: "Easy read", family: "Atkinson Hyperlegible Next" },
  { value: "opendyslexic", label: "Dyslexia friendly", family: "OpenDyslexic" },
] as const;

const waitForBook = (page: Page) =>
  expect(page.locator(".epub-host")).toHaveAttribute("aria-busy", "false", { timeout: 30_000 });

const chapterFont = (page: Page) =>
  page
    .frameLocator(".epub-host iframe")
    .locator("p")
    .first()
    .evaluate((paragraph) => getComputedStyle(paragraph).fontFamily);

/** True when a face of this family finished downloading inside the chapter (a blocked one is "error"). */
const chapterHasFace = (page: Page, family: string) =>
  page.locator(".epub-host iframe").evaluate((frame, name) => {
    const fonts = (frame as HTMLIFrameElement).contentDocument?.fonts;
    return fonts
      ? [...fonts].some((face) => face.family.replaceAll('"', "") === name && face.status === "loaded")
      : false;
  }, family);

const openDisplay = async (page: Page) => {
  if ((page.viewportSize()?.width ?? 1440) <= 768) {
    await page.getByRole("button", { name: "Open reader tools" }).click();
    await page.getByRole("button", { name: "Display and zoom" }).click();
  } else {
    await page.getByRole("button", { name: "Display settings" }).click();
  }
  return page.getByRole("group", { name: "Book font" });
};

test("each easier-to-read font reaches the chapter and survives a reload", async ({
  page,
  context,
}) => {
  const errors: Array<string> = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const fontRequests: Array<string> = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/fonts/")) {
      fontRequests.push(new URL(request.url()).pathname);
    }
  });
  const state = await mockReader(context, "epub");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/read/reader-test");
  await waitForBook(page);
  await page.addStyleTag({ content: "nextjs-portal { display: none }" });

  for (const font of FONTS) {
    const group = await openDisplay(page);
    await group.getByRole("button", { name: font.label, exact: true }).click();
    await expect(group.getByRole("button", { name: font.label, exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect.poll(() => chapterFont(page)).toContain(font.family);
    await expect.poll(() => chapterHasFace(page, font.family)).toBe(true);
    await expect
      .poll(() => (state.preferences as { epub?: { fontFace?: string } } | null)?.epub?.fontFace)
      .toBe(font.value);

    await page.reload();
    await waitForBook(page);
    await expect.poll(() => chapterFont(page)).toContain(font.family);
    await expect.poll(() => chapterHasFace(page, font.family)).toBe(true);
    const again = await openDisplay(page);
    await expect(again.getByRole("button", { name: font.label, exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.keyboard.press("Escape");
  }
  // Both faces came from this site, as woff2 files.
  expect(fontRequests.some((path) => /atkinson.*\.woff2$/.test(path))).toBe(true);
  expect(fontRequests.some((path) => /opendyslexic.*\.woff2$/.test(path))).toBe(true);
  expect(errors).toEqual([]);
});

test("the old font choices still work next to the new ones", async ({ page, context }) => {
  const state = await mockReader(context, "epub");
  // A row saved by an older version.
  state.preferences = { version: 1, epub: { fontFace: "sans" } };
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/read/reader-test");
  await waitForBook(page);
  await expect.poll(() => chapterFont(page)).toContain("Geist");
  const group = await openDisplay(page);
  await expect(group.getByRole("button", { name: "Sans", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await group.getByRole("button", { name: "Publisher", exact: true }).click();
  await expect.poll(() => chapterFont(page)).toContain("Georgia");
});

test("a font name this version doesn't know falls back to the default", async ({
  page,
  context,
}) => {
  const state = await mockReader(context, "epub");
  state.preferences = { version: 1, epub: { fontFace: "papyrus" } };
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/read/reader-test");
  await waitForBook(page);
  await expect.poll(() => chapterFont(page)).toContain("Literata");
  const group = await openDisplay(page);
  await expect(group.getByRole("button", { name: "Literata", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

for (const theme of ["light", "dark"]) {
  test(`font choices are named in their own typeface, 44px and steady on a phone in ${theme}`, async ({
    page,
    context,
  }) => {
    await mockReader(context, "epub");
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    await page.goto("/read/reader-test");
    await waitForBook(page);
    await page.addStyleTag({ content: "nextjs-portal { display: none }" });
    await page.setViewportSize({ width: 375, height: 760 });
    const group = await openDisplay(page);
    await expect(group).toBeVisible();

    const buttons = group.getByRole("button");
    await expect(buttons).toHaveCount(5);
    const boxes = await buttons.evaluateAll((elements) =>
      elements.map((element) => {
        const box = element.getBoundingClientRect();
        return {
          name: element.textContent,
          // Rounded: a 44px button can measure 43.99997px after layout.
          width: Math.round(box.width),
          height: Math.round(box.height),
          left: box.left,
          right: box.right,
          font: getComputedStyle(element).fontFamily,
          overflows: element.scrollWidth > element.clientWidth,
        };
      }),
    );
    for (const box of boxes) {
      expect(box.height, `${box.name} height`).toBeGreaterThanOrEqual(44);
      expect(box.width, `${box.name} width`).toBeGreaterThanOrEqual(44);
      expect(box.left, `${box.name} left`).toBeGreaterThanOrEqual(0);
      expect(box.right, `${box.name} right`).toBeLessThanOrEqual(375);
      expect(box.overflows, `${box.name} text fits`).toBe(false);
    }
    expect(boxes.find((box) => box.name === "Easy read")?.font).toContain("Atkinson Hyperlegible");
    expect(boxes.find((box) => box.name === "Dyslexia friendly")?.font).toContain("OpenDyslexic");

    // Picking a font moves nothing in the panel.
    const layout = () =>
      group.evaluate((element) => {
        const { width, height } = element.getBoundingClientRect();
        return { width: Math.round(width), height: Math.round(height) };
      });
    const before = await layout();
    await group.getByRole("button", { name: "Dyslexia friendly", exact: true }).click();
    await expect.poll(() => chapterFont(page)).toContain("OpenDyslexic");
    await group.getByRole("button", { name: "Easy read", exact: true }).click();
    await expect.poll(() => chapterFont(page)).toContain("Atkinson Hyperlegible");
    expect(await layout()).toEqual(before);

    // Keyboard: the choices are real buttons that Tab reaches and Space chooses.
    await group.getByRole("button", { name: "Sans", exact: true }).focus();
    await page.keyboard.press("Tab");
    await expect(group.getByRole("button", { name: "Easy read", exact: true })).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Space");
    await expect(group.getByRole("button", { name: "Dyslexia friendly", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.screenshot({ path: `test-results/reader-fonts-${theme}-375.png` });
  });
}
