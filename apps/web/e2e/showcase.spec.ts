import { expect, test } from "@playwright/test";
import type { BrowserContext, Page } from "@playwright/test";

const books = [
  {
    id: "show-1",
    title: "The Poetics of Space",
    author: "Gaston Bachelard",
    format: "epub" as const,
    percentComplete: 100,
  },
  {
    id: "show-2",
    title: "Designing Data-Intensive Applications",
    author: "Martin Kleppmann",
    format: "pdf" as const,
    percentComplete: 64,
  },
  {
    id: "show-3",
    title: "In Praise of Shadows",
    author: "Jun'ichirō Tanizaki",
    format: "epub" as const,
    percentComplete: 100,
  },
  {
    id: "show-4",
    title: "A Very Long Book Title About Reading, Remembering, and Returning to Your Favourite Chapters",
    author: null,
    format: "pdf" as const,
    percentComplete: 38,
  },
  {
    id: "show-5",
    title: "The Rings of Saturn",
    author: "W. G. Sebald",
    format: "epub" as const,
    percentComplete: 0,
  },
];

type Mode = "populated" | "empty" | "not-found" | "error" | "loading";

/** One route with mutable state, so a test can switch outcomes without re-installing handlers. */
async function mockShowcase(context: BrowserContext, mode: Mode = "populated") {
  const state = { mode };
  await context.route(/\/api\/v1\/public\/showcase\/.*/, async (route) => {
    if (state.mode === "loading") {
      return;
    }
    if (state.mode === "not-found") {
      return route.fulfill({
        status: 404,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "SHOWCASE_NOT_FOUND", message: "That showcase wasn't found." },
        }),
      });
    }
    if (state.mode === "error") {
      return route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "UNAVAILABLE", message: "Something went wrong while fetching this shelf." },
        }),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        profile: { username: "claire", displayName: "Claire Lindqvist" },
        books: state.mode === "empty" ? [] : books,
      }),
    });
  });
  return state;
}

/** Guards the one thing a public page must never do: scroll sideways. */
async function expectNoOverflow(page: Page) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
}

for (const theme of ["light", "dark"] as const) {
  test(`Showcase shelf fits all sizes in ${theme}`, async ({ page, context }) => {
    await mockShowcase(context);
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    for (const width of [375, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/u/claire");
      await expect(
        page.getByRole("heading", { name: "Claire Lindqvist", exact: true }),
      ).toBeVisible();
      await expect(page.getByText("@claire", { exact: true })).toBeVisible();
      await expect(page.getByText("5 books · 2 finished · 2 in progress")).toBeVisible();
      await expect(
        page.getByRole("list", { name: "Books on this shelf" }).locator(":scope > li"),
      ).toHaveCount(5);
      await expectNoOverflow(page);
      await page.screenshot({ path: `test-results/showcase-${theme}-${width}.png` });
    }
  });
}

test("Showcase filters by reading status and reports honest empty views", async ({
  page,
  context,
}) => {
  await mockShowcase(context);
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto("/u/claire");
  const shelf = page.getByRole("list", { name: "Books on this shelf" });

  await page.getByRole("button", { name: /Finished/ }).click();
  await expect(shelf.locator(":scope > li")).toHaveCount(2);
  await expect(page.getByText("Finished", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: /In progress/ }).click();
  await expect(shelf.locator(":scope > li")).toHaveCount(2);

  await page.getByRole("button", { name: /^All/ }).click();
  await expect(shelf.locator(":scope > li")).toHaveCount(5);
});

test("Showcase never offers a way into a book or its notes", async ({ page, context }) => {
  await mockShowcase(context);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/u/claire");
  await expect(page.getByRole("heading", { name: "Claire Lindqvist" })).toBeVisible();
  // Files, highlights and notes stay private (D006 amended / D095): the shelf is text, not links.
  const shelf = page.getByRole("list", { name: "Books on this shelf" });
  await expect(shelf.getByRole("link")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /download|highlight|note/i })).toHaveCount(0);
  await expect(page.getByRole("link")).toHaveCount(7); // wordmark, header actions, CTA, footer
  expect(new URL(page.url()).pathname).toBe("/u/claire");
});

test("Showcase empty, not found and error states are honest", async ({ page, context }) => {
  const state = await mockShowcase(context, "empty");
  await page.setViewportSize({ width: 1024, height: 900 });

  await page.goto("/u/claire");
  await expect(
    page.getByRole("heading", { name: "No books on this showcase yet." }),
  ).toBeVisible();
  await expect(page.getByText("0 books on this shelf")).toBeVisible();

  state.mode = "not-found";
  await page.goto("/u/missing");
  await expect(page.getByRole("heading", { name: "Showcase not found" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);

  state.mode = "error";
  await page.goto("/u/broken");
  await expect(page.getByRole("heading", { name: "Couldn't load showcase" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();

  state.mode = "populated";
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Claire Lindqvist" })).toBeVisible();
});

test("Showcase theme toggle works while signed out", async ({ page, context }) => {
  await mockShowcase(context);
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto("/u/claire");
  const toggle = page.getByRole("button", { name: "Toggle color theme" });
  await expect(toggle).toBeVisible();
  await toggle.click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await toggle.click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
});
