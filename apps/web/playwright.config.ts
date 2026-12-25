import { defineConfig, devices } from "@playwright/test";

/** Another port lets a second checkout or server run beside the usual one. */
const port = Number(process.env.E2E_PORT ?? 3000);
const baseURL = `http://localhost:${port}`;

/**
 * Chromium alone is the default, for speed. Firefox and WebKit (Safari's engine) run when asked for:
 *   npm run test:e2e -w web -- --project=firefox
 *   E2E_ALL_BROWSERS=1 npm run test:e2e -w web
 * Test workers load this file again without the command line, so the choice travels in the env.
 */
if (process.argv.some((arg) => /^(--project=)?(firefox|webkit)$/.test(arg))) {
  process.env.E2E_ALL_BROWSERS = "1";
}
const allBrowsers = Boolean(process.env.E2E_ALL_BROWSERS);

/**
 * Few E2E smokes (D074 / D096). Public pages only — no Neon/auth required.
 * Local: `npm run test:e2e -w web` (install browsers once: `npx playwright install`)
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
    // A worker could answer requests before the test's mocks see them.
    serviceWorkers: "block",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    ...(allBrowsers
      ? [
          { name: "firefox", use: { ...devices["Desktop Firefox"] } },
          { name: "webkit", use: { ...devices["Desktop Safari"] } },
        ]
      : []),
  ],
  webServer: {
    command: `npm run dev -w web -- --port ${port}`,
    cwd: "../..",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
