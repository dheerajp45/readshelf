import { expect, test } from "@playwright/test";
import type { BrowserContext, Locator, Page } from "@playwright/test";

/** Yearly reading goal on Home and in Settings (D129). */

const user = {
  id: "goal-test-user",
  name: "Goal Reader",
  email: "goal@example.com",
  emailVerified: true,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
};

type Goal = { kind: "books" | "hours"; target: number };
type Progress = { done: number; status: "reached" | "on_track" | "behind"; behind: number };

async function mockApp(
  context: BrowserContext,
  options: { goal?: Goal | null; progress?: Progress; failGoal?: boolean } = {},
) {
  const state = {
    goal: options.goal ?? null,
    progress: options.progress ?? { done: 9, status: "on_track" as const, behind: 0 },
    failGoal: options.failGoal ?? false,
    failSave: false,
    writes: [] as Array<{ method: string; body: unknown }>,
  };

  await context.addCookies([
    {
      name: "better-auth.session_token",
      value: "goal-test-session",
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
    const fail = (message: string) => json({ error: { code: "UNAVAILABLE", message } }, 400);

    if (path === "/api/auth/get-session") {
      return json({
        user,
        session: {
          id: "goal-test-session",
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
          bookCount: 0,
          usedBytes: 0,
          quotaBytes: 250_000_000,
          maxFileBytes: 50_000_000,
          uploadsEnabled: true,
        },
      });
    }
    if (path === "/api/v1/books") {
      return json({ books: [] });
    }
    if (path === "/api/v1/activity/goal") {
      if (method === "GET") {
        return state.failGoal
          ? fail("Not now.")
          : json({ year: 2027, goal: state.goal, progress: state.goal ? state.progress : null });
      }
      if (state.failSave) {
        return fail("Your goal couldn't be saved. Try again.");
      }
      state.writes.push({ method, body: request.postDataJSON() });
      state.goal = method === "PUT" ? (request.postDataJSON() as Goal) : null;
      return method === "PUT"
        ? json({ year: 2027, goal: state.goal, progress: state.progress })
        : route.fulfill({ status: 204 });
    }
    if (path === "/api/v1/activity/summary") {
      return json({
        timezone: "Asia/Kolkata",
        today: { date: "2027-05-20", seconds: 0 },
        week: { startDate: "2027-05-17", endDate: "2027-05-23", seconds: 0 },
        allTimeSeconds: 0,
        currentStreak: 0,
        longestStreak: 0,
        heatmap: { from: "2026-05-21", to: "2027-05-20", days: [] },
        trackingNote: null,
      });
    }
    if (path === "/api/v1/activity/settings") {
      return json({ readingTimezone: "Asia/Kolkata", shareReadingActivity: false, showcaseEnabled: false });
    }
    if (path === "/api/v1/devices") {
      return json({ devices: [] });
    }
    return json({ error: { code: "TEST_NOT_MOCKED", message: path } }, 404);
  });

  return state;
}

/** Height of the area that reacts to a finger, including a button's invisible edge. */
async function touchHeight(target: Locator): Promise<number> {
  return target.evaluate((element) => {
    const edge = getComputedStyle(element, "::after");
    const extra =
      edge.position === "absolute"
        ? Number.parseFloat(edge.top) + Number.parseFloat(edge.bottom)
        : 0;
    return element.getBoundingClientRect().height - (extra || 0);
  });
}

async function expectNoOverflow(page: Page) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
    .toBeLessThanOrEqual(1);
}

const setLink = (page: Page) => page.getByRole("button", { name: "Set a yearly goal" });
const card = (page: Page) => page.getByRole("region", { name: "Yearly goal" });

for (const theme of ["light", "dark"] as const) {
  for (const width of [1280, 375]) {
    test(`Set, change and remove a goal from Home (${width}px, ${theme})`, async ({
      page,
      context,
    }, testInfo) => {
      const state = await mockApp(context);
      await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/home");
      await expect(setLink(page)).toBeVisible({ timeout: 15_000 });
      await expect(card(page)).toHaveCount(0);
      // The Next dev badge covers the bottom row of the phone sheet.
      await page.addStyleTag({ content: "nextjs-portal { display: none }" });
      expect(await touchHeight(setLink(page))).toBeGreaterThanOrEqual(44);

      await setLink(page).click();
      const dialog = page.getByRole("dialog", { name: "Set a yearly goal" });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText(/read in 2027\?/)).toBeVisible();
      await expect(dialog.getByRole("button", { name: "Remove goal" })).toHaveCount(0);
      await page.screenshot({ path: testInfo.outputPath(`goal-dialog-${width}-${theme}.png`) });
      if (width === 375) {
        for (const control of [
          dialog.locator("label").filter({ hasText: /^Books$/ }),
          dialog.locator("label").filter({ hasText: /^Hours$/ }),
          dialog.getByLabel("Number of books"),
          dialog.getByRole("button", { name: "Set goal" }),
          dialog.getByRole("button", { name: "Close" }),
        ]) {
          expect(await touchHeight(control)).toBeGreaterThanOrEqual(44);
        }
        // A bottom sheet: it sits on the lower edge and spans the screen
        await expect
          .poll(async () => {
            const box = await dialog.boundingBox();
            return box && Math.round(box.y + box.height) === 800 && Math.round(box.width) === 375;
          })
          .toBe(true);
      }

      await dialog.getByLabel("Number of books").fill("24");
      await dialog.getByRole("button", { name: "Set goal" }).click();
      await expect(dialog).toBeHidden();
      await expect(card(page).getByText("9 of 24 books in 2027", { exact: true })).toBeVisible();
      await expect(card(page).getByText("On track", { exact: true })).toBeVisible();
      await expect(card(page).getByRole("progressbar")).toHaveAttribute(
        "aria-valuetext",
        "9 of 24 books in 2027",
      );
      const change = card(page).getByRole("button", { name: "Change yearly goal" });
      await expect(change).toBeFocused();
      if (width === 375) {
        expect(await touchHeight(change)).toBeGreaterThanOrEqual(44);
      }
      await expectNoOverflow(page);
      await page.screenshot({
        path: testInfo.outputPath(`goal-card-${width}-${theme}.png`),
        fullPage: true,
      });

      await change.click();
      const edit = page.getByRole("dialog", { name: "Change your goal" });
      await expect(edit.getByLabel("Number of books")).toHaveValue("24");
      await edit.getByRole("button", { name: "Remove goal" }).click();
      await expect(edit).toBeHidden();
      await expect(card(page)).toHaveCount(0);
      await expect(setLink(page)).toBeFocused();
      expect(state.writes).toEqual([
        { method: "PUT", body: { kind: "books", target: 24 } },
        { method: "DELETE", body: null },
      ]);
    });
  }
}

test("The whole goal can be set with the keyboard", async ({ page, context }) => {
  const state = await mockApp(context);
  await page.goto("/home");
  await expect(setLink(page)).toBeVisible({ timeout: 15_000 });
  await setLink(page).focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Set a yearly goal" });
  await expect(dialog).toBeVisible();

  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("radio", { name: "Books" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(dialog.getByRole("radio", { name: "Hours" })).toBeChecked();
  await page.keyboard.press("Tab");
  await expect(dialog.getByLabel("Number of hours")).toBeFocused();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("100");
  await page.keyboard.press("Enter");
  await expect(card(page).getByText("9 of 100 hours in 2027", { exact: true })).toBeVisible();
  expect(state.writes).toEqual([{ method: "PUT", body: { kind: "hours", target: 100 } }]);

  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Change your goal" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(card(page).getByRole("button", { name: "Change yearly goal" })).toBeFocused();
});

test("A wrong number and a failed save explain themselves and keep what was typed", async ({
  page,
  context,
}) => {
  const state = await mockApp(context);
  await page.goto("/home");
  await setLink(page).click({ timeout: 15_000 });
  const dialog = page.getByRole("dialog", { name: "Set a yearly goal" });
  const number = dialog.getByLabel("Number of books");

  await number.fill("0");
  await dialog.getByRole("button", { name: "Set goal" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Enter a whole number from 1 to 1,000.");
  await expect(number).toBeFocused();
  expect(state.writes).toEqual([]);

  await number.fill("30");
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  state.failSave = true;
  await dialog.getByRole("button", { name: "Set goal" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Your goal couldn't be saved. Try again.");
  await expect(number).toHaveValue("30");

  state.failSave = false;
  await dialog.getByRole("button", { name: "Set goal" }).click();
  await expect(card(page).getByText("9 of 30 books in 2027", { exact: true })).toBeVisible();
});

test("The card stays gentle when behind and says when the goal is reached", async ({
  page,
  context,
}) => {
  const state = await mockApp(context, {
    goal: { kind: "books", target: 24 },
    progress: { done: 7, status: "behind", behind: 2 },
  });
  await page.goto("/home");
  await expect(card(page).getByText("2 behind", { exact: true })).toBeVisible({ timeout: 15_000 });

  state.progress = { done: 26, status: "reached", behind: 0 };
  await page.reload();
  await expect(card(page).getByText("26 of 24 books in 2027", { exact: true })).toBeVisible();
  await expect(card(page).getByText("Goal reached", { exact: true })).toBeVisible();
  await expect(card(page).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100");
});

test("A goal that can't load offers another try", async ({ page, context }) => {
  const state = await mockApp(context, { goal: { kind: "books", target: 24 }, failGoal: true });
  await page.goto("/home");
  const alert = page.getByRole("alert").filter({ hasText: "Couldn't load your yearly goal." });
  await expect(alert).toBeVisible({ timeout: 15_000 });
  state.failGoal = false;
  await alert.getByRole("button", { name: "Try again" }).click();
  await expect(card(page).getByText("9 of 24 books in 2027", { exact: true })).toBeVisible();
});

test("Settings can set and remove the goal, and its search finds it", async ({
  page,
  context,
}, testInfo) => {
  const state = await mockApp(context);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/settings?q=yearly+goal");
  const section = page.locator("#settings-analytics");
  await expect(section.getByText("Yearly goal", { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("heading", { name: "Appearance", exact: true })).toBeHidden();

  await section.getByRole("button", { name: "Set a yearly goal" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Set goal" }).click();
  await expect(section.getByText("9 of 12 books in 2027", { exact: true })).toBeVisible();

  const change = section.getByRole("button", { name: "Change or remove goal" });
  await page.screenshot({ path: testInfo.outputPath("goal-settings-1280.png") });
  await expect(change).toBeFocused();
  await change.click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove goal" }).click();
  await expect(section.getByRole("button", { name: "Set a yearly goal" })).toBeFocused();
  expect(state.writes.map((write) => write.method)).toEqual(["PUT", "DELETE"]);

  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/settings/analytics");
  const phoneButton = page.getByRole("button", { name: "Set a yearly goal" });
  await expect(phoneButton).toBeVisible();
  expect(await touchHeight(phoneButton)).toBeGreaterThanOrEqual(44);
  await expectNoOverflow(page);
});
