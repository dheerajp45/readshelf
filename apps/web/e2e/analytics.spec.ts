import { expect, test } from "@playwright/test";
import type { BrowserContext, Page } from "@playwright/test";

const user = {
  id: "analytics-test-user",
  name: "Analytics Reader",
  email: "analytics@example.com",
  emailVerified: true,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
};

function heatmapDays() {
  const days: Array<{ date: string; seconds: number }> = [];
  const end = Date.UTC(2026, 11, 20);
  for (let i = 364; i >= 0; i--) {
    const date = new Date(end - i * 86_400_000).toISOString().slice(0, 10);
    days.push({ date, seconds: date === "2026-12-20" ? 30 : date === "2026-12-18" ? 1800 : 0 });
  }
  return days;
}

const summary = {
  timezone: "Asia/Kolkata",
  today: { date: "2026-12-20", seconds: 30 },
  week: { startDate: "2026-12-14", endDate: "2026-12-20", seconds: 1830 },
  allTimeSeconds: 7200,
  currentStreak: 2,
  longestStreak: 5,
  heatmap: { from: "2025-12-21", to: "2026-12-20", days: heatmapDays() },
  trackingNote: null,
};

const books = {
  completedBookCount: 1,
  pdfProgress: { savedPages: 130, totalPages: 300, bookCount: 2 },
  books: [
    {
      bookId: "book-done",
      title: "Finished Essays",
      author: "A. Writer",
      format: "pdf",
      percentComplete: 100,
      completed: true,
      pdfProgress: { savedPage: 100, totalPages: 100 },
    },
    {
      bookId: "book-epub",
      title: "Reflowable Novel",
      author: null,
      format: "epub",
      percentComplete: 42,
      completed: false,
      pdfProgress: null,
    },
    {
      bookId: "book-pdf",
      title: "Halfway Manual",
      author: "B. Writer",
      format: "pdf",
      percentComplete: 15,
      completed: false,
      pdfProgress: { savedPage: 30, totalPages: 200 },
    },
  ],
};

type Failures = { summary?: boolean; books?: boolean; day?: boolean };

async function mockApp(context: BrowserContext, failures: Failures = {}, signedIn = true) {
  const state = {
    failures,
    timezone: "Asia/Kolkata" as string | null,
    shareReadingActivity: false,
    dayRequests: [] as Array<string>,
    timezonePatches: [] as Array<string>,
  };

  if (signedIn) {
    await context.addCookies([
      {
        name: "better-auth.session_token",
        value: "analytics-test-session",
        url: "http://localhost:3000/",
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);
  }

  await context.route(/\/api\//, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    const fail = (message: string) =>
      json({ error: { code: "UNAVAILABLE", message } }, 500);

    if (path === "/api/auth/get-session") {
      return signedIn
        ? json({
            user,
            session: {
              id: "analytics-test-session",
              userId: user.id,
              expiresAt: "2099-01-01T00:00:00Z",
              createdAt: user.createdAt,
              updatedAt: user.updatedAt,
            },
          })
        : json(null);
    }
    if (path === "/api/v1/me") {
      return json({
        user,
        library: { bookCount: 3, usedBytes: 1000, quotaBytes: 250_000_000, maxFileBytes: 50_000_000, uploadsEnabled: true },
      });
    }
    if (path === "/api/v1/activity/summary") {
      return state.failures.summary ? fail("Couldn't load your reading activity.") : json(summary);
    }
    if (path === "/api/v1/activity/books") {
      return state.failures.books ? fail("Couldn't load your book progress.") : json(books);
    }
    if (path.startsWith("/api/v1/activity/days/")) {
      const date = path.split("/").at(-1)!;
      state.dayRequests.push(date);
      if (state.failures.day) {
        return fail("day failed");
      }
      return json({
        date,
        timezone: "Asia/Kolkata",
        totalSeconds: date === "2026-12-18" ? 1800 : 0,
        browserSeconds: date === "2026-12-18" ? 1800 : 0,
        paperSeconds: 0,
        books:
          date === "2026-12-18"
            ? [{ bookId: "book-pdf", title: "Halfway Manual", author: "B. Writer", browserSeconds: 1800, paperSeconds: 0, totalSeconds: 1800 }]
            : [],
      });
    }
    if (path === "/api/v1/activity/settings") {
      if (method === "PATCH") {
        const body = request.postDataJSON() as { readingTimezone?: string; shareReadingActivity?: boolean };
        if (body.readingTimezone) {
          state.timezone = body.readingTimezone;
          state.timezonePatches.push(body.readingTimezone);
        }
        if (body.shareReadingActivity !== undefined) {
          state.shareReadingActivity = body.shareReadingActivity;
        }
      }
      return json({
        readingTimezone: state.timezone,
        shareReadingActivity: state.shareReadingActivity,
        showcaseEnabled: true,
      });
    }
    if (path === "/api/v1/settings/reading") {
      return json({ settings: null });
    }
    if (path === "/api/v1/account/auth-methods") {
      return json({ hasPassword: true, hasGoogle: false, canSetPassword: false, canChangePassword: true, canConnectGoogle: true });
    }
    if (path === "/api/v1/devices") {
      return method === "POST"
        ? json({ device: { id: "dev-1", label: "Chrome", lastSeenAt: user.createdAt, createdAt: user.createdAt, revokedAt: null } })
        : json({ devices: [] });
    }
    if (path === "/api/v1/showcase") {
      return json({
        showcase: { enabled: true, username: "analytics_reader", displayName: user.name },
        books: [],
      });
    }
    if (path === "/api/v1/webhooks") {
      return json({ endpoints: [] });
    }
    if (path === "/api/v1/books") {
      return json({ books: [] });
    }
    if (path === "/api/v1/public/showcase/analytics_reader") {
      return json({
        profile: { username: "analytics_reader", displayName: user.name, shareReadingActivity: true },
        books: [],
      });
    }
    if (path === "/api/v1/public/showcase/analytics_reader/activity") {
      return json({
        timezone: "Asia/Kolkata",
        heatmap: { from: "2025-12-21", to: "2026-12-20", days: heatmapDays() },
      });
    }
    if (path.startsWith("/api/v1/public/showcase/analytics_reader/activity/days/")) {
      return json({ date: path.split("/").at(-1), totalSeconds: 0, entries: [] });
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
  test(`Analytics shows private metrics and fits 375px in ${theme}`, async ({ page, context }) => {
    await mockApp(context);
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto("/analytics");

    await expect(page.getByRole("heading", { name: "Analytics", exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("Reading days follow your account timezone, Asia/Kolkata.")).toBeVisible();
    const totals = page.getByRole("region", { name: "Reading time" });
    await expect(totals.getByText("2 hr", { exact: true })).toBeVisible();
    const summary = page.getByRole("region", { name: "Book progress summary" });
    await expect(summary.getByText("1 book", { exact: true })).toBeVisible();
    await expect(summary.getByText("130 of 300 pages")).toBeVisible();
    const progress = page.getByRole("region", { name: "Book progress" });
    await expect(progress.getByText("42%", { exact: true }).filter({ visible: true })).toBeVisible();
    await expect(
      progress.getByText("Saved progress", { exact: true }).filter({ visible: true }),
    ).toBeVisible();
    await expect(progress.getByText("Page 30 of 200").filter({ visible: true })).toBeVisible();
    await expect(progress.getByText("Page 100 of 100").filter({ visible: true })).toBeVisible();
    await expect(
      progress.getByText("Complete", { exact: true }).filter({ visible: true }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Finished Essays" })).toHaveAttribute("href", "/read/book-done");
    await expect(
      page.getByText("Progress reflects your saved place. It does not count every page visited or reread."),
    ).toBeVisible();
    await expectNoOverflow(page);

    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(nav.getByRole("link")).toHaveText(["Home", "Library", "Highlights", "Analytics", "Settings"]);
    await expect(nav.getByRole("link", { name: "Analytics" })).toHaveAttribute("aria-current", "page");
  });
}

test("Analytics is in desktop navigation and Home stays available", async ({ page, context }) => {
  await mockApp(context);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/home");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link")).toHaveText(["Home", "Library", "Highlights", "Analytics", "Settings"], {
    timeout: 15_000,
  });
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "View analytics" })).toHaveAttribute("href", "/analytics");
  await expect(page.getByRole("link", { name: "Open library" }).first()).toHaveAttribute("href", "/library");
  await nav.getByRole("link", { name: "Analytics" }).click();
  await expect(page).toHaveURL(/\/analytics$/);
  await expect(nav.getByRole("link", { name: "Analytics" })).toHaveAttribute("aria-current", "page");
});

test("signed-out Analytics redirects to sign-in with the return destination", async ({ page, context }) => {
  await mockApp(context, {}, false);
  await page.goto("/analytics");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fanalytics/);
});

test("keyboard and date input select heatmap days", async ({ page, context }) => {
  const state = await mockApp(context);
  await page.goto("/analytics");
  const today = page.getByRole("button", { name: "20 December 2026: less than one minute" });
  await expect(today).toBeVisible({ timeout: 15_000 });
  await expect(today).toHaveAttribute("aria-current", "date");

  await today.focus();
  await page.keyboard.press("ArrowLeft");
  const weekBefore = page.getByRole("button", { name: "13 December 2026: no reading" });
  await expect(weekBefore).toBeFocused();
  expect(state.dayRequests).not.toContain("2026-12-13");
  await page.keyboard.press("Enter");
  await expect(weekBefore).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => state.dayRequests.includes("2026-12-13")).toBe(true);

  await page.getByLabel("Choose a day").fill("2026-12-18");
  await expect(page.getByRole("button", { name: "18 December 2026: 30 minutes" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByText("30 min", { exact: true }).last()).toBeVisible();
});

test("a book-progress failure keeps reading time visible", async ({ page, context }) => {
  const state = await mockApp(context, { books: true });
  await page.goto("/analytics");
  await expect(page.getByRole("region", { name: "Reading time" }).getByText("2 hr")).toBeVisible({
    timeout: 15_000,
  });
  await expect(
    page
      .getByRole("region", { name: "Book progress summary" })
      .getByText("Couldn't load your book progress."),
  ).toBeVisible();
  state.failures.books = false;
  await page.getByRole("button", { name: "Try again" }).first().click();
  await expect(page.getByText("130 of 300 pages")).toBeVisible();
});

test("a summary failure keeps book progress visible", async ({ page, context }) => {
  await mockApp(context, { summary: true });
  await page.goto("/analytics");
  await expect(page.getByText("130 of 300 pages")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("link", { name: "Reflowable Novel" })).toBeVisible();
  await expect(page.getByText("Couldn't load your reading activity.")).toBeVisible();
});

test("day detail failure offers retry and empty days explain themselves", async ({ page, context }) => {
  const state = await mockApp(context, { day: true });
  await page.goto("/analytics");
  await expect(page.getByText("Couldn't load that day.")).toBeVisible({ timeout: 15_000 });
  state.failures.day = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("No reading logged this day.")).toBeVisible();
});

test("Settings places timezone controls under Analytics", async ({ page, context }) => {
  const state = await mockApp(context);
  state.timezone = "Pacific/Chatham";
  await page.goto("/settings");
  const section = page.locator("#settings-analytics");
  await expect(section.getByRole("heading", { name: "Analytics", exact: true })).toBeVisible({
    timeout: 15_000,
  });
  await expect(section.getByText("Your timezone determines reading days, weekly totals, and streaks.")).toBeVisible();
  const select = section.getByLabel("Reading timezone");
  await expect(select).toHaveValue("Pacific/Chatham");
  await expect(page.locator("#settings-reading").getByLabel("Reading timezone")).toHaveCount(0);
  await expect(section.getByRole("link", { name: "View analytics" })).toHaveAttribute("href", "/analytics");

  await select.selectOption("Europe/Paris");
  await expect(section.getByText("Saved", { exact: true })).toBeVisible();
  expect(state.timezonePatches).toContain("Europe/Paris");

  const order = [
    "Account",
    "Reading",
    "Analytics",
    "Appearance",
    "Export",
    "Signed-in browsers",
    "Integrations",
    "Danger zone",
  ];
  const sectionLinks = page
    .getByRole("navigation", { name: "Settings sections" })
    .getByRole("link");
  await expect(sectionLinks).toHaveText(order);

  await expect(
    page.getByText(
      "Share reading time, streaks, and the activity calendar on your public shelf. Private-book activity stays anonymous. Completed-book and saved-progress analytics remain private.",
    ),
  ).toBeVisible();

  // Phones list the same sections, in the same order, on the index (each row adds a summary).
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(sectionLinks).toHaveText(order.map((label) => new RegExp(`^${label}`)));
});

test("public activity sharing still renders and excludes private analytics", async ({ page, context }) => {
  await mockApp(context);
  const publicBodies: Array<string> = [];
  page.on("response", async (response) => {
    if (response.url().includes("/public/showcase/analytics_reader/activity")) {
      publicBodies.push(await response.text());
    }
  });
  await page.goto("/u/analytics_reader");
  await expect(page.getByRole("heading", { name: "Reading activity" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "20 December 2026: less than one minute" })).toHaveAttribute(
    "aria-current",
    "date",
  );
  await expect(page.getByLabel("Choose a day")).toBeVisible();
  await expect(page.getByText("130 of 300 pages")).toHaveCount(0);
  expect(publicBodies.length).toBeGreaterThan(0);
  for (const body of publicBodies) {
    expect(body).not.toContain("completedBookCount");
    expect(body).not.toContain("pdfProgress");
    expect(body).not.toContain("savedPages");
  }
  await expectNoOverflow(page);
});
