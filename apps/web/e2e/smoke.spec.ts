import { expect, test } from "@playwright/test";

test.describe("public smoke", () => {
  test("landing loads", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /your pdfs and epubs/i })).toBeVisible();
    await expect(page.getByRole("link", { name: "Readshelf" }).first()).toBeVisible();
  });

  test("sign-in page loads", async ({ page }) => {
    await page.goto("/sign-in");
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  });

  test("sign-up page loads", async ({ page }) => {
    await page.goto("/sign-up");
    await expect(page.getByRole("heading", { name: "Start your Readshelf" })).toBeVisible();
    const continueButton = page.getByRole("button", { name: "Continue with Google" });
    await expect(continueButton).toBeDisabled();
    await page.getByRole("checkbox").check();
    await expect(continueButton).toBeEnabled();
  });

  test("terms page loads", async ({ page }) => {
    await page.goto("/terms");
    await expect(page.getByRole("heading", { name: /terms of use/i })).toBeVisible();
  });

  test("unknown route shows 404", async ({ page }) => {
    await page.goto("/this-route-does-not-exist");
    await expect(page.getByText("404")).toBeVisible();
    await expect(page.getByRole("heading", { name: /isn't on the shelf/i })).toBeVisible();
  });
});
