import { expect, test } from "@playwright/test";
import type { BrowserContext } from "@playwright/test";

const user = {
  id: "settings-test-user",
  name: "Test Reader",
  email: "reader@example.com",
  emailVerified: true,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
};

const devices = [
  {
    id: "dev-current",
    label: "Chrome on Windows",
    lastSeenAt: "2026-12-10T10:00:00Z",
    createdAt: "2026-12-01T00:00:00Z",
    revokedAt: null,
  },
  {
    id: "dev-other",
    label: "Safari on iPhone",
    lastSeenAt: "2026-12-09T20:00:00Z",
    createdAt: "2026-12-02T00:00:00Z",
    revokedAt: null,
  },
];

async function mockSettings(context: BrowserContext) {
  await context.addCookies([
    {
      name: "better-auth.session_token",
      value: "settings-test-session",
      url: "http://localhost:3000/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);

  const state = {
    devices: structuredClone(devices),
    readingPreferences: null as unknown,
    readingPuts: [] as Array<{ preferences: { epub?: { fontPct?: number; theme?: string } } }>,
    revoked: [] as Array<string>,
    showcase: {
      enabled: true,
      username: "reader",
      displayName: user.name,
    },
    showcaseBooks: [
      {
        id: "book-1",
        title: "The Timeless Way of Building",
        author: "Christopher Alexander",
        format: "epub",
        showcaseVisible: true,
        percentComplete: 45,
      },
    ],
    endpoints: [
      {
        id: "hook-1",
        url: "https://example.com/hooks/readshelf",
        subscribedTypes: ["progress.updated", "highlight.created"],
        enabled: true,
        createdAt: "2026-12-05T00:00:00Z",
      },
    ],
  };

  await context.route(/\/api\//, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    const respond = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

    if (path === "/api/auth/get-session") {
      return respond({
        user,
        session: {
          id: "settings-test-session",
          userId: user.id,
          expiresAt: "2099-01-01T00:00:00Z",
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
        },
      });
    }
    if (path === "/api/v1/me") {
      return respond({
        user,
        library: {
          bookCount: 1,
          usedBytes: 8_000_000,
          quotaBytes: 250_000_000,
          maxFileBytes: 50_000_000,
          uploadsEnabled: true,
        },
      });
    }
    if (path === "/api/v1/account/auth-methods") {
      return respond({
        hasPassword: false,
        hasGoogle: true,
        canSetPassword: true,
        canChangePassword: false,
        canConnectGoogle: false,
      });
    }
    if (path === "/api/v1/settings/reading") {
      if (method === "PUT") {
        const body = request.postDataJSON() as (typeof state.readingPuts)[number];
        state.readingPuts.push(body);
        state.readingPreferences = body.preferences;
      }
      return respond({
        settings: state.readingPreferences
          ? { preferences: state.readingPreferences }
          : null,
      });
    }
    if (path === "/api/v1/devices") {
      if (method === "POST") {
        return respond({ device: state.devices[0] });
      }
      return respond({ devices: state.devices });
    }
    if (path.startsWith("/api/v1/devices/") && method === "DELETE") {
      const id = path.split("/").at(-1)!;
      state.revoked.push(id);
      state.devices = state.devices.filter((device) => device.id !== id);
      return route.fulfill({ status: 204 });
    }
    if (path === "/api/v1/showcase") {
      if (method === "PATCH") {
        Object.assign(state.showcase, request.postDataJSON());
      }
      return respond({ showcase: state.showcase, books: state.showcaseBooks });
    }
    if (path === "/api/v1/webhooks") {
      return respond({ endpoints: state.endpoints });
    }
    return respond({ error: { code: "TEST_NOT_MOCKED", message: path } }, 404);
  });

  return state;
}

for (const theme of ["light", "dark"] as const) {
  test(`Settings fits all sizes in ${theme}`, async ({ page, context }) => {
    await mockSettings(context);
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);

    for (const width of [375, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const expectNoOverflow = async () => {
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(overflow, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(1);
      };
      await page.goto("/settings");
      await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible({
        timeout: 15_000,
      });
      await expect(page.getByText("Make Readshelf feel right for you.")).toBeVisible();
      // Below lg the index links to one screen per section.
      if (width < 1024) {
        await expectNoOverflow();
        await page.goto("/settings/account");
      }
      await expect(page.getByRole("heading", { name: "Account", exact: true })).toBeVisible();
      await expect(
        page.locator("#settings-account").getByText("reader@example.com", { exact: true }),
      ).toBeVisible();
      await expectNoOverflow();
    }
  });
}

test("Reading defaults save and update the preview", async ({ page, context }) => {
  const state = await mockSettings(context);
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Reading", exact: true })).toBeVisible({
    timeout: 15_000,
  });

  await page.getByText("Large", { exact: true }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();

  expect(state.readingPuts.length).toBeGreaterThan(0);
  expect(state.readingPuts.at(-1)?.preferences.epub?.fontPct).toBe(115);

  const preview = page.getByText(/A room meant for sustained thought/);
  await expect(preview).toHaveCSS("font-size", "18.4px");
});

test("Appearance persists the app theme", async ({ page, context }) => {
  await mockSettings(context);
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Appearance", exact: true })).toBeVisible({
    timeout: 15_000,
  });

  await page.getByText("Match system", { exact: true }).click();
  await page.getByText("Dark", { exact: true }).click();

  await expect(page.locator("html")).toHaveClass(/dark/);
  const saved = await page.evaluate(() => localStorage.getItem("theme"));
  expect(saved).toBe("dark");
});

test("Devices, integrations disclosure and deletion dialog stay functional", async ({
  page,
  context,
}) => {
  const state = await mockSettings(context);
  await page.goto("/settings");
  await expect(page.getByText("This browser", { exact: true })).toBeVisible({ timeout: 15_000 });

  await page.getByRole("button", { name: "Sign out device" }).click();
  await expect(page.getByText("Safari on iPhone", { exact: true })).toHaveCount(0);
  expect(state.revoked).toContain("dev-other");

  const details = page.locator("details");
  await expect(details).not.toHaveAttribute("open", "");
  await page.getByText("Webhooks", { exact: true }).click();
  await expect(page.getByLabel("Endpoint URL", { exact: true })).toBeVisible();
  await expect(page.getByText("https://example.com/hooks/readshelf")).toBeVisible();

  await page.getByRole("button", { name: "Delete account", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: /Delete your account/ });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("Section search filters settings, keeps it in the URL and clears", async ({
  page,
  context,
}) => {
  await mockSettings(context);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Account", exact: true })).toBeVisible({
    timeout: 15_000,
  });
  const search = page.getByRole("searchbox", { name: "Search settings" });
  await page.keyboard.press("Control+k");
  await expect(search).toBeFocused();

  await search.fill("line spacing");
  await expect(page.getByRole("heading", { name: "Reading", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Account", exact: true })).toBeHidden();
  await expect(page).toHaveURL(/\/settings\?q=line(\+|%20)spacing$/);

  await search.fill("zzz");
  await expect(page.getByRole("heading", { name: /No settings match/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Reading", exact: true })).toBeHidden();
  await page.getByRole("button", { name: "Clear search", exact: true }).last().click();
  await expect(page.getByRole("heading", { name: "Account", exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/settings$/);
});

test("Phone: index opens a section screen and back returns", async ({ page, context }) => {
  await mockSettings(context);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/settings");
  const index = page.getByRole("navigation", { name: "Settings sections" });
  await expect(index.getByRole("link")).toHaveCount(7, { timeout: 15_000 });
  const dock = page.getByRole("navigation", { name: "Main" });
  await expect(dock).toBeVisible();

  const search = page.getByRole("searchbox", { name: "Search settings" });
  await search.fill("line spacing");
  await expect(index.getByRole("link")).toHaveCount(1);
  await expect(index.getByRole("link", { name: /Reading/ })).toBeVisible();
  await search.fill("");

  await index.getByRole("link", { name: /Devices/ }).click();
  await expect(page).toHaveURL(/\/settings\/devices$/);
  await expect(page).toHaveTitle(/Devices settings/);
  const heading = page.getByRole("heading", { level: 1, name: "Devices", exact: true });
  await expect(heading).toBeFocused();
  await expect(page.getByText("This browser", { exact: true })).toBeVisible();
  await expect(dock).toHaveCount(0);

  await page.getByRole("link", { name: "Back to settings" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeFocused();
  await expect(dock).toBeVisible();
  // Back went through history rather than pushing, so forward returns to the section.
  await page.goForward();
  await expect(heading).toBeFocused();

  // A direct visit has no index behind it; the back control still leads there.
  await page.goto("/settings/appearance");
  await page.getByRole("link", { name: "Back to settings" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(index).toBeVisible();

  await page.goto("/settings#settings-reading");
  await expect(page).toHaveURL(/\/settings\/reading$/);
  await expect(page.getByRole("heading", { level: 1, name: "Reading" })).toBeVisible();

  await page.goto("/settings/nope");
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "This page is missing from the shelf." }),
  ).toBeVisible();
});

test("Phone: account deletion returns land on the Danger zone", async ({ page, context }) => {
  await mockSettings(context);
  await page.setViewportSize({ width: 375, height: 812 });
  const dialog = page.getByRole("dialog", { name: "Delete your account?" });

  for (const path of ["/settings/danger?deleteAccount=1", "/settings?deleteAccount=1"]) {
    await page.goto(path);
    await expect(dialog).toBeVisible({ timeout: 15_000 });
    await expect(page).toHaveURL(/\/settings\/danger\?deleteAccount=1$/);
    await expect(dialog.getByText(`Account: ${user.email}`)).toBeVisible();
    await expect(dialog.getByLabel("Type your account email to confirm")).toBeVisible();

    await dialog.getByRole("button", { name: "Keep my account" }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/settings\/danger$/);
    await expect(page.getByRole("heading", { level: 1, name: "Danger zone" })).toBeVisible();
  }
});

test("Desktop: a section address opens the full page at that section", async ({
  page,
  context,
}) => {
  await mockSettings(context);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/settings/devices");
  await expect(page).toHaveURL(/\/settings#settings-devices$/, { timeout: 15_000 });
  await expect(page.getByRole("heading", { name: "Devices", exact: true })).toBeInViewport();
  await expect(page.getByRole("heading", { name: "Account", exact: true })).toBeAttached();

  await page.goto("/settings/danger?deleteAccount=1");
  await expect(page.getByRole("dialog", { name: "Delete your account?" })).toBeVisible();
  await expect(page).toHaveURL(/\/settings\?deleteAccount=1#settings-danger$/);
});
