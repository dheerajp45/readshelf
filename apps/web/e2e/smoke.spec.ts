import { expect, test } from "@playwright/test";

test.describe("public smoke", () => {
  test("landing loads", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /your books\.\s*your place\.\s*wherever you read/i }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Readshelf" }).first()).toBeVisible();
  });

  test("landing blocks below the screen play once when reached", async ({ page }) => {
    await page.goto("/");
    const armed = page.locator('[data-motion="armed"]');
    await expect.poll(() => armed.count()).toBeGreaterThan(4);
    for (const id of ["reading", "notes", "across-devices", "private", "analytics"]) {
      await page.locator(`#${id}`).scrollIntoViewIfNeeded();
      const blocks = page.locator(`#${id} [data-motion="armed"]`);
      await page.locator(`#${id}`).evaluate((el) => el.scrollIntoView({ block: "end" }));
      await expect(blocks).toHaveCount(0);
    }
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(page.locator("[data-motion]")).toHaveCount(0);

    const toggle = page.getByRole("switch", { name: /Piranesi/ });
    await toggle.click();
    await expect(toggle).not.toBeChecked();
    await expect(page.getByText("2 of 13 books shown")).toBeVisible();
  });

  test("landing previews answer hover, tap and clicks", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "On this page" });
    await nav.getByRole("link", { name: "Notes" }).click();
    await expect(nav.locator("[aria-current]")).toHaveText("Notes");

    const pink = page.getByRole("button", { name: "Pink" });
    await pink.click();
    await expect(pink).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#notes mark")).toHaveCSS("background-image", /249, 168, 212/);

    await page.getByRole("button", { name: "Jump there" }).click();
    await expect(page.getByText("Moved to p. 195 from your phone.")).toBeVisible();

    await page.getByRole("switch", { name: /Distributed/ }).click();
    await expect(page.locator('.lm-slot[data-shown="true"]')).toHaveCount(4);

    const heatmap = page.locator("#analytics [role=img] > .grid-flow-col");
    await heatmap.scrollIntoViewIfNeeded();
    const box = await heatmap.boundingBox();
    if (!box) {
      throw new Error("heatmap has no box");
    }
    await heatmap.hover({ position: { x: box.width - 5, y: box.height - 5 } });
    await expect(page.getByText("Today · 42 min")).toBeVisible();
  });

  test("landing shows the finished page with reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.getByText("Notes and highlights", { exact: true })).toBeAttached();
    const allVisible = await page.evaluate(
      () =>
        document.querySelectorAll(".lm-rise").length > 0 &&
        [...document.querySelectorAll(".landing [class*='lm-']:not([data-shown='false'])")].every(
          (el) => getComputedStyle(el).opacity === "1",
        ),
    );
    expect(allVisible).toBe(true);
  });

  test("sign-in page loads", async ({ page }) => {
    await page.goto("/sign-in");
    await expect(page.getByRole("heading", { name: "Open your shelf" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  });

  test("sign-up page loads", async ({ page }) => {
    await page.goto("/sign-up");
    await expect(page.getByRole("heading", { name: "Start your shelf" })).toBeVisible();
    const continueButton = page.getByRole("button", { name: "Continue with Google" });
    await expect(continueButton).toBeEnabled();
    await expect(page.getByRole("button", { name: "Create account" })).toBeDisabled();
    await continueButton.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/only upload files I have the right to store/)).toBeVisible();
    await expect(dialog.getByRole("link", { name: "terms", exact: true })).toHaveAttribute(
      "href",
      "/terms",
    );
    await expect(dialog.getByRole("link", { name: "privacy notice" })).toHaveAttribute(
      "href",
      "/privacy",
    );
    await expect(dialog.getByRole("checkbox")).not.toBeChecked();
    await expect(dialog.getByRole("button", { name: "Agree and continue" })).toBeDisabled();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/\/sign-up$/);
    await page.getByRole("checkbox").check();
    await expect(page.getByRole("button", { name: "Create account" })).toBeEnabled();
    await expect(continueButton).toBeEnabled();
  });

  test("terms, privacy and report pages load cleanly across widths and themes", async ({
    page,
  }) => {
    for (const theme of ["light", "dark"] as const) {
      await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
      for (const route of [
        { path: "/terms", heading: /terms of use/i },
        { path: "/privacy", heading: /^privacy$/i },
        { path: "/report", heading: /report content/i },
      ]) {
        await page.setViewportSize({ width: 375, height: 812 });
        await page.goto(route.path);
        await expect(page.getByRole("heading", { name: route.heading })).toBeVisible();
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
          .toBe(true);
        await page.setViewportSize({ width: 1440, height: 900 });
        await expect(page.getByRole("complementary", { name: "On this page" })).toBeVisible();
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
          .toBe(true);
      }
    }
  });

  test("unknown route shows 404", async ({ page }) => {
    await page.goto("/this-route-does-not-exist");
    await expect(page.getByText("404")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /this page is missing from the shelf/i }),
    ).toBeVisible();
  });
});
