import { expect, test } from "@playwright/test";
import type { BrowserContext, Page } from "@playwright/test";

const user = {
  id: "home-test-user",
  name: "Home Reader",
  email: "home@example.com",
  emailVerified: true,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
};

function heatmapDays() {
  const days: Array<{ date: string; seconds: number }> = [];
  const end = Date.UTC(2026, 11, 20);
  for (let i = 364; i >= 0; i--) {
    const date = new Date(end - i * 86_400_000).toISOString().slice(0, 10);
    const seconds =
      date === "2026-12-20" ? 30 : date === "2026-12-18" ? 1800 : date === "2026-12-14" ? 900 : 0;
    days.push({ date, seconds });
  }
  return days;
}

const summary = {
  timezone: "Asia/Kolkata",
  today: { date: "2026-12-20", seconds: 30 },
  week: { startDate: "2026-12-14", endDate: "2026-12-20", seconds: 2730 },
  allTimeSeconds: 7200,
  currentStreak: 2,
  longestStreak: 5,
  heatmap: { from: "2025-12-21", to: "2026-12-20", days: heatmapDays() },
  trackingNote: null,
};

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

function libraryBook(id: string, title: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    title,
    author: `${title} Author`,
    format: "epub",
    byteSize: 1000,
    totalPages: null,
    totalChars: 1000,
    percentComplete: 0,
    currentPosition: null,
    progressUpdatedAt: null,
    hasCover: false,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

const inProgressBooks = [
  libraryBook("b-old", "Oldest Started", { percentComplete: 12, progressUpdatedAt: "2026-11-02T10:00:00Z" }),
  libraryBook("b-done", "Finished Already", { percentComplete: 100, progressUpdatedAt: minutesAgo(5) }),
  libraryBook("b-new", "Never Opened", { createdAt: "2026-12-10T00:00:00Z" }),
  libraryBook("b-recent", "Most Recent Read", {
    percentComplete: 63.4,
    progressUpdatedAt: minutesAgo(30),
    format: "pdf",
    totalPages: 200,
  }),
  libraryBook("b-mid", "Middle Read", { percentComplete: 41, progressUpdatedAt: "2026-12-01T10:00:00Z" }),
];

type Options = {
  books?: Array<Record<string, unknown>>;
  failBooks?: boolean;
  failSummary?: boolean;
};

async function mockApp(context: BrowserContext, options: Options = {}) {
  const state = {
    books: options.books ?? inProgressBooks,
    failBooks: options.failBooks ?? false,
    failSummary: options.failSummary ?? false,
  };

  await context.addCookies([
    {
      name: "better-auth.session_token",
      value: "home-test-session",
      url: "http://localhost:3000/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);

  await context.route(/\/api\//, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    const fail = (message: string) => json({ error: { code: "UNAVAILABLE", message } }, 500);

    if (path === "/api/auth/get-session") {
      return json({
        user,
        session: {
          id: "home-test-session",
          userId: user.id,
          expiresAt: "2099-01-01T00:00:00Z",
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
        },
      });
    }
    if (path === "/api/v1/me") {
      return json({
        user,
        library: {
          bookCount: state.books.length,
          usedBytes: 1000,
          quotaBytes: 250_000_000,
          maxFileBytes: 50_000_000,
          uploadsEnabled: true,
        },
      });
    }
    if (path === "/api/v1/books") {
      return state.failBooks ? fail("Couldn't load your books.") : json({ books: state.books });
    }
    if (path === "/api/v1/activity/summary") {
      return state.failSummary ? fail("Couldn't load your reading time.") : json(summary);
    }
    if (path === "/api/v1/review/today") {
      return json({ date: "2026-12-20", hasHighlights: false, pickedCount: 0, cards: [] });
    }
    if (path === "/api/v1/activity/goal") {
      return json({ year: 2026, goal: null, progress: null });
    }
    if (path === "/api/v1/activity/settings") {
      return json({ readingTimezone: "Asia/Kolkata", shareReadingActivity: false, showcaseEnabled: false });
    }
    if (path === "/api/v1/devices") {
      return method === "POST"
        ? json({ device: { id: "dev-1", label: "Chrome", lastSeenAt: user.createdAt, createdAt: user.createdAt, revokedAt: null } })
        : json({ devices: [] });
    }
    if (path === "/api/v1/settings/reading") {
      return json({ settings: null });
    }
    return json({ error: { code: "TEST_NOT_MOCKED", message: path } }, 404);
  });

  return state;
}

async function expectNoOverflow(page: Page) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
    .toBeLessThanOrEqual(1);
}

for (const theme of ["light", "dark"] as const) {
  for (const viewport of [
    { width: 1280, height: 900 },
    { width: 375, height: 800 },
  ]) {
    test(`Home shows continue reading and this week (${viewport.width}px, ${theme})`, async ({
      page,
      context,
    }, testInfo) => {
      await mockApp(context);
      await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
      await page.setViewportSize(viewport);
      await page.goto("/home");

      await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible({
        timeout: 15_000,
      });
      const continueSection = page.getByRole("region", { name: "Continue reading" });

      // Hero = most recently read; the rest follow newest → oldest. Finished and never-opened are excluded.
      const hero = continueSection.getByTestId("continue-hero");
      await expect(hero).toHaveAttribute("href", "/read/b-recent");
      await expect(hero).toHaveAccessibleName("Resume Most Recent Read");
      await expect(hero.getByText("63%", { exact: true })).toBeVisible();
      await expect(hero.getByText(/^Last read \d+ min ago$/)).toBeVisible();
      await expect(hero.getByText("Resume", { exact: true })).toBeVisible();

      const more = continueSection.getByRole("list", { name: "More books in progress" });
      await expect(more.getByRole("link")).toHaveCount(2);
      await expect(more.getByRole("link").nth(0)).toHaveAccessibleName("Resume Middle Read");
      await expect(more.getByRole("link").nth(0)).toHaveAttribute("href", "/read/b-mid");
      await expect(more.getByRole("link").nth(1)).toHaveAccessibleName("Resume Oldest Started");
      await expect(more.getByText("41%", { exact: true })).toBeVisible();
      await expect(continueSection.getByText("Finished Already")).toHaveCount(0);
      await expect(continueSection.getByText("Never Opened")).toHaveCount(0);

      // This week at a glance: the shared summary numbers, this week only.
      const week = page.getByRole("region", { name: "This week" });
      // Today is 30 s: same "0 min" rounding the Analytics totals use.
      await expect(week.getByText("0 min", { exact: true })).toBeVisible();
      await expect(week.getByText("45 min", { exact: true })).toBeVisible();
      await expect(week.getByText("2 days", { exact: true })).toBeVisible();
      const strip = week.getByRole("list", { name: "Reading per day this week" });
      await expect(strip.getByRole("listitem")).toHaveCount(7);
      await expect(strip.getByRole("listitem").nth(0)).toHaveText(/14 December 2026: 15 minutes/);
      await expect(strip.getByRole("listitem").nth(4)).toHaveText(/18 December 2026: 30 minutes/);
      await expect(strip.getByRole("listitem").nth(6)).toHaveAttribute("aria-current", "date");
      await expect(week.getByRole("link", { name: "See all analytics" })).toHaveAttribute(
        "href",
        "/analytics",
      );

      // The year view lives on Analytics only.
      await expect(page.getByText("Last 365 days")).toHaveCount(0);
      await expect(page.getByLabel("Choose a day")).toHaveCount(0);
      await expect(page.getByText("All time", { exact: true })).toHaveCount(0);
      await expect(page.getByText("Longest streak", { exact: true })).toHaveCount(0);
      await expect(page.getByRole("button", { name: /December 2026:/ })).toHaveCount(0);

      await expectNoOverflow(page);
      await page.screenshot({
        path: testInfo.outputPath(`home-${viewport.width}-${theme}.png`),
        fullPage: true,
      });
    });
  }
}

test("Home with no books offers the first upload", async ({ page, context }, testInfo) => {
  await mockApp(context, { books: [] });
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/home");
  const continueSection = page.getByRole("region", { name: "Continue reading" });
  await expect(continueSection.getByText("No books yet.")).toBeVisible({ timeout: 15_000 });
  await expect(continueSection.getByRole("link", { name: "Upload your first book" })).toHaveAttribute(
    "href",
    "/library",
  );
  await expectNoOverflow(page);
  await page.screenshot({ path: testInfo.outputPath("home-no-books-375.png"), fullPage: true });
});

test("Home with only unopened books suggests what to start", async ({ page, context }, testInfo) => {
  await mockApp(context, {
    books: [
      libraryBook("u-1", "First Upload", { createdAt: "2026-12-01T00:00:00Z" }),
      libraryBook("u-2", "Second Upload", { createdAt: "2026-12-05T00:00:00Z" }),
      libraryBook("u-done", "Done Book", { percentComplete: 100, progressUpdatedAt: minutesAgo(60) }),
    ],
  });
  await page.goto("/home");
  const start = page.getByRole("region", { name: "Start reading" });
  await expect(start).toBeVisible({ timeout: 15_000 });
  const links = start.getByRole("list", { name: "Books to start" }).getByRole("link");
  await expect(links).toHaveCount(2);
  await expect(links.nth(0)).toHaveAccessibleName("Start Second Upload");
  await expect(links.nth(0)).toHaveAttribute("href", "/read/u-2");
  await expect(links.nth(1)).toHaveAccessibleName("Start First Upload");
  await expect(page.getByRole("region", { name: "Continue reading" })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("home-start-reading.png"), fullPage: true });
});

test("Home sections fail and retry independently", async ({ page, context }) => {
  const state = await mockApp(context, { failBooks: true, failSummary: true });
  await page.goto("/home");
  const continueSection = page.getByRole("region", { name: "Continue reading" });
  const week = page.getByRole("region", { name: "This week" });
  await expect(continueSection.getByRole("alert")).toHaveText(/Couldn't load your books\./, {
    timeout: 15_000,
  });
  await expect(week.getByRole("alert")).toHaveText(/Couldn't load your reading time\./);

  state.failBooks = false;
  await continueSection.getByRole("button", { name: "Try again" }).click();
  await expect(continueSection.getByTestId("continue-hero")).toHaveAttribute("href", "/read/b-recent");
  await expect(week.getByRole("alert")).toBeVisible();

  state.failSummary = false;
  await week.getByRole("button", { name: "Try again" }).click();
  await expect(week.getByText("45 min", { exact: true })).toBeVisible();
});
