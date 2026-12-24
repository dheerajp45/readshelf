import { expect, test } from "@playwright/test";

test.describe("public smoke", () => {
  test("landing loads", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /your books\.\s*your place\.\s*wherever you read/i }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Readshelf" }).first()).toBeVisible();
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
