import { expect, test } from "@playwright/test";

test("Google signup sends consent and rejects unsafe return URLs", async ({ page, context }) => {
  let submitted: Record<string, unknown> | undefined;
  await context.route(/\/api\/auth\/sign-in\/social$/, async (route) => {
    submitted = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        code: "GOOGLE_NOT_CONFIGURED",
        message: "Google sign-in is not available yet. Try again later.",
      }),
    });
  });
  await page.goto("/sign-up?next=//attacker.example");
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Create account" })).toBeDisabled();
  // Missing consent opens the dialog instead of starting OAuth.
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("button", { name: "Agree and continue" })).toBeDisabled();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(submitted).toBeUndefined();

  await page.getByRole("button", { name: "Continue with Google" }).click();
  await page.getByRole("dialog").getByRole("checkbox").check();
  await page.getByRole("button", { name: "Agree and continue" }).click();
  await expect(
    page.getByText("Google sign-in is not available yet. Try again later."),
  ).toBeVisible();
  expect(submitted).toMatchObject({
    provider: "google",
    callbackURL: "/home",
    requestSignUp: true,
    additionalData: { termsAccepted: true },
  });
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeEnabled();
  await expect(page.locator('input[type="password"]')).toHaveCount(1);
});

test("Email signup needs consent, sends it, and shows a taken email", async ({ page, context }) => {
  let body: Record<string, unknown> | undefined;
  let consent: string | undefined;
  await context.route(/\/api\/auth\/sign-up\/email$/, async (route) => {
    body = route.request().postDataJSON() as Record<string, unknown>;
    consent = route.request().headers()["x-terms-accepted"];
    await route.fulfill({
      status: 422,
      contentType: "application/json",
      body: JSON.stringify({ code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL", message: "Taken" }),
    });
  });
  await page.goto("/sign-up");
  const create = page.getByRole("button", { name: "Create account" });
  await page.getByLabel("Name").fill("Asha");
  await page.getByLabel("Email").fill("Asha@Example.com");
  await page.getByLabel("Password", { exact: true }).fill("a-good-password");
  await expect(create).toBeDisabled();
  await page.getByRole("checkbox").check();
  await create.click();
  await expect(page.getByText("This email already has an account. Sign in instead.")).toBeVisible();
  expect(body).toMatchObject({ name: "Asha", email: "asha@example.com", password: "a-good-password" });
  expect(consent).toBe("true");
  await expect(create).toBeEnabled();
});

test("Google errors and failed network requests are recoverable", async ({ page, context }) => {
  await page.goto("/sign-in?error=access_denied&next=/settings");
  await expect(
    page.getByText("Google sign-in was cancelled. Try again when you're ready."),
  ).toBeVisible();
  await context.route(/\/api\/auth\/sign-in\/social$/, (route) => route.abort("failed"));
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(
    page.getByText("Couldn't reach Google sign-in. Check your connection and try again."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeEnabled();
  await expect(page.getByRole("link", { name: "Create an account" })).toHaveAttribute(
    "href",
    "/sign-up?next=%2Fsettings",
  );
});

test("Sign-in puts Google first and explains a forgotten password", async ({ page, context }) => {
  let submitted: Record<string, unknown> | undefined;
  await context.route(/\/api\/auth\/sign-in\/email$/, async (route) => {
    submitted = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({ code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid" }),
    });
  });
  await page.goto("/sign-in?next=/settings");
  const google = page.getByRole("button", { name: "Continue with Google" });
  const email = page.getByLabel("Email");
  await expect(email).toBeVisible();
  expect((await google.boundingBox())!.y).toBeLessThan((await email.boundingBox())!.y);

  const help = page.getByRole("button", { name: "Forgot password?" });
  await expect(help).toHaveAttribute("aria-expanded", "false");
  await help.click();
  await expect(help).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText(/There is no password reset email yet/)).toBeVisible();

  await email.fill("Reader@Example.com");
  await page.getByLabel("Password", { exact: true }).fill("wrong-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Email or password is incorrect.")).toBeVisible();
  expect(submitted).toMatchObject({ email: "reader@example.com" });
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeEnabled();
});

test("old password pages are removed", async ({ page }) => {
  for (const path of ["/forgot-password", "/reset-password"]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
  }
});

test("Auth book fits common screens without scrolling", async ({ page }) => {
  for (const [width, height, routes] of [
    [1366, 625, ["sign-in", "sign-up"]],
    [1536, 730, ["sign-in", "sign-up"]],
    [1024, 700, ["sign-in", "sign-up"]],
    [390, 664, ["sign-in"]],
    [390, 740, ["sign-up"]],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const route of routes) {
      await page.goto(`/${route}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollHeight - innerHeight))
        .toBeLessThanOrEqual(0);
    }
  }
});

for (const theme of ["light", "dark"] as const) {
  test(`Auth pages fit phones, tablets and desktop in ${theme} mode`, async ({
    page,
  }, testInfo) => {
    test.slow(); // many sizes in one test; WebKit needs about 30 s
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    // In dark mode the room is dark but the book stays cream paper with dark ink (D116).
    const surface = theme === "light" ? "rgb(255, 255, 255)" : "rgb(232, 224, 209)";
    const fg = theme === "light" ? "rgb(23, 23, 26)" : "rgb(29, 26, 22)";
    const accent = theme === "light" ? "rgb(52, 81, 209)" : "rgb(42, 64, 166)";
    for (const width of [375, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      for (const route of ["sign-in", "sign-up"]) {
        await page.goto(`/${route}`);
        await expect(page.locator("html")).toHaveClass(new RegExp(theme));
        await expect(page.locator("[data-auth-book]")).toBeVisible();
        await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("color", fg);
        await expect(page.getByRole("region", { name: "About Readshelf" })).toBeVisible({
          visible: width >= 768,
        });
        await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
        if (route === "sign-up") {
          await expect(page.getByRole("button", { name: "Continue with Google" })).toBeEnabled();
          await expect(page.getByRole("checkbox")).toHaveCSS("background-color", surface);
          await page.getByRole("checkbox").check();
          await expect(page.getByRole("checkbox")).toHaveCSS("background-color", accent);
          await expect(page.getByRole("button", { name: "Create account" })).toBeEnabled();
        }
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        ).toBe(true);
        await page.screenshot({
          path: testInfo.outputPath(`${route}-${theme}-${width}.png`),
          fullPage: true,
        });
      }
    }
  });
}

test("Auth theme choice persists across routes and reloads without hydration errors", async ({
  page,
}) => {
  const errors: Array<string> = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Toggle color theme" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page.getByRole("heading", { name: "Start your shelf" })).toBeVisible();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("link", { name: "Back to home" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  // Vercel's own script only exists on Vercel; Firefox reports the 404 as a type "mismatch"
  const ours = errors.filter((message) => !message.includes("/_vercel/"));
  expect(ours.filter((message) => /hydrat|mismatch|uncaught/i.test(message))).toEqual([]);
});

test("returning from Google never deletes an account without confirmation", async ({
  page,
  context,
}, testInfo) => {
  const user = {
    id: "test-user",
    name: "Reader",
    email: "reader@example.com",
    emailVerified: true,
    createdAt: "2026-12-08T10:00:00Z",
    updatedAt: "2026-12-08T10:00:00Z",
  };
  await context.addCookies([
    {
      name: "better-auth.session_token",
      value: "test-session",
      url: "http://localhost:3000/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  let deletions = 0;
  // Intercept before navigation so AppShell's useSession never hits Express.
  await context.route(/\/api\//, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/get-session") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          user,
          session: {
            id: "test-session",
            userId: user.id,
            expiresAt: "2099-01-01T00:00:00Z",
            createdAt: user.createdAt,
            updatedAt: user.updatedAt,
          },
        }),
      });
      return;
    }
    if (path === "/api/v1/me") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          user,
          library: { usedBytes: 0, quotaBytes: 250_000_000, bookCount: 0, uploadsEnabled: true },
        }),
      });
      return;
    }
    if (path === "/api/v1/account/auth-methods") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          hasPassword: false,
          hasGoogle: true,
          canSetPassword: true,
          canChangePassword: false,
          canConnectGoogle: false,
        }),
      });
      return;
    }
    if (path === "/api/v1/settings/reading") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ settings: null }),
      });
      return;
    }
    if (path === "/api/v1/showcase") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ showcase: { enabled: false, username: null }, books: [] }),
      });
      return;
    }
    if (path === "/api/v1/webhooks") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ enabled: false, endpoints: [] }),
      });
      return;
    }
    if (path === "/api/v1/account/sessions") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ sessions: [] }),
      });
      return;
    }
    if (path === "/api/v1/account" && route.request().method() === "DELETE") {
      deletions++;
      expect(route.request().postDataJSON()).toEqual({ confirmEmail: user.email });
      await route.fulfill({
        status: 403,
        contentType: "application/json",
        body: JSON.stringify({
          error: {
            code: "REAUTH_REQUIRED",
            message: "Sign in with Google again before deleting your account.",
          },
        }),
      });
      return;
    }
    await route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
  });
  await page.setViewportSize({ width: 375, height: 850 });
  await page.goto("/settings?deleteAccount=1");
  // The open modal hides the background Settings heading from role queries.
  // Wait for the actual confirmation UI, allowing for cold route compilation.
  await expect(page.getByRole("dialog", { name: "Delete your account?" })).toBeVisible({
    timeout: 15_000,
  });
  expect(deletions).toBe(0);
  await expect(page.getByText(`Account: ${user.email}`)).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("delete-confirmation-mobile.png"),
    fullPage: true,
  });
  await page.getByLabel("Type your account email to confirm").fill(user.email);
  // The Next.js dev-tools indicator (dev mode only) sits over the bottom sheet's footer.
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  await page.getByRole("button", { name: "Delete everything" }).click();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  expect(deletions).toBe(1);
  await expect(page.getByRole("button", { name: "Delete everything" })).toHaveCount(0);
});
