import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AddressInfo } from "node:net";
import express from "express";

const { database, deleteFiles, sweepFiles, scheduleSweep } = vi.hoisted(() => ({
  database: { user: [], session: [], account: [], verification: [] } as Record<
    "user" | "session" | "account" | "verification",
    Array<Record<string, unknown>>
  >,
  deleteFiles: vi.fn(),
  sweepFiles: vi.fn(),
  scheduleSweep: vi.fn(),
}));

vi.mock("../src/env.js", () => ({
  env: {
    NODE_ENV: "test",
    WEB_ORIGIN: "http://localhost:3000",
    BETTER_AUTH_SECRET: "test-only-google-auth-secret-at-least-32-characters",
    GOOGLE_CLIENT_ID: "test-client",
    GOOGLE_CLIENT_SECRET: "test-secret",
  },
  isProduction: false,
}));
vi.mock("../src/db.js", () => ({
  prisma: {
    user: {
      findUnique: vi.fn(
        async ({ where }: { where: { id: string } }) =>
          database.user.find((u) => u.id === where.id) ?? null,
      ),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Record<string, unknown>;
        }) => {
          const user = database.user.find((u) => u.id === where.id);
          if (!user) {
            return null;
          }
          Object.assign(user, data);
          return user;
        },
      ),
    },
    account: {
      findMany: vi.fn(async ({ where }: { where: { userId: string } }) =>
        database.account.filter((account) => account.userId === where.userId),
      ),
    },
  },
}));
vi.mock("../src/services/books.js", () => ({
  deleteAllUserObjects: deleteFiles,
  sweepUserObjects: sweepFiles,
  scheduleDelayedUserSweep: scheduleSweep,
}));
vi.mock("better-auth/adapters/prisma", async () => {
  const { memoryAdapter } = await import("better-auth/adapters/memory");
  return { prismaAdapter: () => memoryAdapter(database) };
});

import { auth } from "../src/auth.js";
import { TOS_VERSION } from "../src/auth-policy.js";
import { env } from "../src/env.js";
import { accountRouter } from "../src/routes/account.js";
import { errorHandler } from "../src/errors.js";

let identity = {
  id: "google-reader",
  email: "reader@example.com",
  emailVerified: true,
  name: "Reader",
};
const app = express();
app.use(express.json());
app.use("/account", accountRouter);
app.use(errorHandler);
const server = app.listen(0, "127.0.0.1");
let accountURL: string;

function cookies(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
}

function post(
  path: string,
  body: Record<string, unknown>,
  cookie = "",
  origin = env.WEB_ORIGIN,
  headers: Record<string, string> = {},
) {
  return auth.handler(
    new Request(`${env.WEB_ORIGIN}/api/auth${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", origin, cookie, ...headers },
      body: JSON.stringify(body),
    }),
  );
}

async function start(signUp = false, cookie = "", additionalData: Record<string, unknown> = {}) {
  return post(
    "/sign-in/social",
    {
      provider: "google",
      callbackURL: "/library",
      errorCallbackURL: "/sign-in",
      requestSignUp: signUp,
      additionalData: { ...(signUp ? { termsAccepted: true } : {}), ...additionalData },
    },
    cookie,
  );
}

async function finish(started: Response) {
  expect(started.status).toBe(200);
  const { url } = (await started.json()) as { url: string };
  const state = new URL(url).searchParams.get("state")!;
  return auth.handler(
    new Request(
      `${env.WEB_ORIGIN}/api/auth/callback/google?code=test-code&state=${encodeURIComponent(state)}`,
      {
        headers: { cookie: cookies(started) },
      },
    ),
  );
}

async function registerGoogle() {
  const response = await finish(await start(true));
  expect(response.headers.get("location")).toBe("/library");
  return cookies(response);
}

async function registerEmail(email = "reader@example.com", password = "password123") {
  const response = await post(
    "/sign-up/email",
    { email, password, name: "Reader" },
    "",
    env.WEB_ORIGIN,
    { "x-terms-accepted": "true" },
  );
  expect(response.status).toBe(200);
  return cookies(response);
}

beforeAll(async () => {
  const context = await auth.$context;
  context.rateLimit.enabled = false;
  const google = context.socialProviders.find((provider) => provider.id === "google")!;
  // Only the external Google exchange is substituted; real Better Auth state, cookies,
  // identity policy, database hooks and session handling run against its memory adapter.
  google.validateAuthorizationCode = async () => ({ accessToken: "test-access-token" });
  google.getUserInfo = async () => {
    const { id, ...user } = identity;
    return { user, data: { sub: id } };
  };
  if (!server.listening) {
    await new Promise<void>((resolve) => {
      server.once("listening", resolve);
    });
  }
  accountURL = `http://127.0.0.1:${(server.address() as AddressInfo).port}/account`;
});

beforeEach(() => {
  for (const rows of Object.values(database)) {
    rows.length = 0;
  }
  identity = {
    id: "google-reader",
    email: "reader@example.com",
    emailVerified: true,
    name: "Reader",
  };
  deleteFiles.mockReset();
  sweepFiles.mockReset();
  scheduleSweep.mockReset();
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

describe("Google authentication", () => {
  it("registers with consent and preserves the user ID on returning sign-in", async () => {
    await registerGoogle();
    expect(database.user).toHaveLength(1);
    const user = database.user[0]!;
    expect(user.emailVerified).toBe(true);
    expect(user.tosVersion).toBe(TOS_VERSION);
    expect(user.tosAcceptedAt).toBeTruthy();
    expect(database.account[0]!.providerId).toBe("google");
    await finish(await start());
    expect(database.user).toHaveLength(1);
    expect(database.session.every((session) => session.userId === user.id)).toBe(true);
  });

  it("does not implicitly register from Sign in", async () => {
    const response = await finish(await start());
    expect(response.headers.get("location")).toContain("error=");
    expect(database.user).toHaveLength(0);
  });

  it("rejects signup without terms, including forged server context", async () => {
    const response = await start(true, "", {
      termsAccepted: false,
      serverContext: { termsAccepted: true },
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: "TERMS_REQUIRED" });
    expect(database.user).toHaveLength(0);
  });

  it("rejects an unverified Google email", async () => {
    identity.emailVerified = false;
    const response = await finish(await start(true));
    expect(response.headers.get("location")).toContain("GOOGLE_EMAIL_NOT_VERIFIED");
    expect(database.user).toHaveLength(0);
    expect(database.session).toHaveLength(0);
  });

  it("refuses a callback without its state cookie", async () => {
    const response = await start(true);
    const { url } = (await response.json()) as { url: string };
    const state = new URL(url).searchParams.get("state")!;
    const callback = await auth.handler(
      new Request(`${env.WEB_ORIGIN}/api/auth/callback/google?code=test&state=${state}`),
    );
    expect(callback.headers.get("location")).toContain("error=");
    expect(database.user).toHaveLength(0);
  });

  it("blocks disabled users on the next Google sign-in", async () => {
    await registerGoogle();
    database.user[0]!.disabledAt = new Date();
    const sessions = database.session.length;
    const response = await finish(await start());
    expect(response.headers.get("location")).toContain("ACCOUNT_DISABLED");
    expect(database.session).toHaveLength(sessions);
  });

  it("does not switch identities during deletion reauthentication", async () => {
    const originalCookie = await registerGoogle();
    const originalUser = database.user[0]!.id;
    identity = { ...identity, id: "other-google-user", email: "other@example.com" };
    await registerGoogle();
    const response = await finish(
      await start(false, originalCookie, { purpose: "delete-account" }),
    );
    expect(response.headers.get("location")).toContain("ACCOUNT_MISMATCH");
    expect(database.user.some((user) => user.id === originalUser)).toBe(true);
    expect(deleteFiles).not.toHaveBeenCalled();
  });

  it("does not implicitly link Google to an existing email/password account", async () => {
    await registerEmail();
    const userId = database.user[0]!.id;
    const response = await finish(await start());
    expect(response.headers.get("location")).toContain("account_not_linked");
    expect(database.user).toHaveLength(1);
    expect(database.user[0]!.id).toBe(userId);
    expect(database.account.every((account) => account.providerId === "credential")).toBe(true);
  });

  it.each([
    "/request-password-reset",
    "/reset-password",
    "/set-password",
    "/send-verification-email",
    "/delete-user",
    "/unlink-account",
  ])("removes the public %s endpoint", async (path) => {
    expect((await post(path, {})).status).toBe(404);
  });

  it("rejects cross-origin sign-in and extra scopes", async () => {
    expect(
      (await post("/sign-in/social", { provider: "google" }, "", "https://attacker.example"))
        .status,
    ).toBe(403);
    expect(
      (await post("/sign-in/social", { provider: "google", scopes: ["gmail.readonly"] })).status,
    ).toBe(400);
  });
});

describe("email/password and account linking", () => {
  it("creates an unverified email/password account and signs it in again (D117)", async () => {
    await registerEmail();
    expect(database.user).toHaveLength(1);
    expect(database.user[0]!.emailVerified).toBe(false);
    expect(database.user[0]!.tosVersion).toBe("2026-12-25");
    expect(database.account[0]!.providerId).toBe("credential");
    expect(database.account[0]!.password).not.toBe("password123");
    const again = await post("/sign-in/email", { email: "reader@example.com", password: "password123" });
    expect(again.status).toBe(200);
    expect(database.session).toHaveLength(2);
  });

  it("rejects email signup without terms", async () => {
    const response = await post("/sign-up/email", {
      email: "reader@example.com",
      password: "password123",
      name: "Reader",
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: "TERMS_REQUIRED" });
    expect(database.user).toHaveLength(0);
  });

  it("refuses a second signup for an email that already exists via Google", async () => {
    await registerGoogle();
    const response = await post(
      "/sign-up/email",
      { email: "reader@example.com", password: "password123", name: "Other" },
      "",
      env.WEB_ORIGIN,
      { "x-terms-accepted": "true" },
    );
    expect(response.status).toBe(422);
    expect(database.user).toHaveLength(1);
    expect(database.account.every((account) => account.providerId === "google")).toBe(true);
  });

  it("caps very long names from Google", async () => {
    identity.name = "x".repeat(5000);
    await registerGoogle();
    expect((database.user[0]!.name as string).length).toBe(100);
  });

  it("lets a Google-only user set a first password while the session is fresh", async () => {
    const cookie = await registerGoogle();
    const set = await fetch(`${accountURL}/password`, {
      method: "POST",
      headers: {
        cookie,
        origin: env.WEB_ORIGIN,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ newPassword: "password123", confirmPassword: "password123" }),
    });
    expect(set.status).toBe(204);
    expect(
      database.account.some(
        (account) => account.providerId === "credential" && Boolean(account.password),
      ),
    ).toBe(true);

    const methods = await fetch(`${accountURL}/auth-methods`, { headers: { cookie } });
    expect(methods.status).toBe(200);
    expect(await methods.json()).toMatchObject({
      hasPassword: true,
      hasGoogle: true,
      canSetPassword: false,
      canChangePassword: true,
      canConnectGoogle: false,
    });

    const signIn = await post("/sign-in/email", {
      email: "reader@example.com",
      password: "password123",
    });
    expect(signIn.status).toBe(200);
    const body = (await signIn.json()) as { user?: { id: string } };
    expect(body.user?.id).toBe(database.user[0]!.id);
  });

  it("rejects set-password when the session is stale", async () => {
    const cookie = await registerGoogle();
    database.session[0]!.createdAt = new Date(Date.now() - 301_000);
    const set = await fetch(`${accountURL}/password`, {
      method: "POST",
      headers: {
        cookie,
        origin: env.WEB_ORIGIN,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ newPassword: "password123", confirmPassword: "password123" }),
    });
    expect(set.status).toBe(403);
    expect(await set.json()).toMatchObject({ error: { code: "REAUTH_REQUIRED" } });
    expect(database.account.every((account) => account.providerId === "google")).toBe(true);
  });

  it("rejects set-password when a password already exists", async () => {
    const cookie = await registerEmail();
    // Fresh session from signup
    const set = await fetch(`${accountURL}/password`, {
      method: "POST",
      headers: {
        cookie,
        origin: env.WEB_ORIGIN,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ newPassword: "password456", confirmPassword: "password456" }),
    });
    expect(set.status).toBe(400);
    expect(await set.json()).toMatchObject({ error: { code: "PASSWORD_ALREADY_SET" } });
  });

  it("changes an existing password and signs in with the new one", async () => {
    await registerEmail();
    const signedIn = await post("/sign-in/email", {
      email: "reader@example.com",
      password: "password123",
    });
    expect(signedIn.status).toBe(200);
    const cookie = cookies(signedIn);
    const changed = await post(
      "/change-password",
      {
        currentPassword: "password123",
        newPassword: "password456",
        revokeOtherSessions: false,
      },
      cookie,
    );
    expect(changed.status).toBe(200);

    const oldPassword = await post("/sign-in/email", {
      email: "reader@example.com",
      password: "password123",
    });
    expect(oldPassword.status).toBe(401);

    const newPassword = await post("/sign-in/email", {
      email: "reader@example.com",
      password: "password456",
    });
    expect(newPassword.status).toBe(200);
  });

  it("starts Google linking for a signed-in password user", async () => {
    const cookie = await registerEmail();
    const link = await post(
      "/link-social",
      {
        provider: "google",
        callbackURL: "/settings",
        errorCallbackURL: "/settings",
      },
      cookie,
    );
    expect(link.status).toBe(200);
    const body = (await link.json()) as { url?: string; redirect?: boolean };
    expect(body.redirect).toBe(true);
    expect(body.url).toContain("accounts.google.com");
  });

  it("completes Google linking and verifies the email", async () => {
    const cookie = await registerEmail();
    const userId = database.user[0]!.id as string;
    expect(database.user[0]!.emailVerified).toBe(false);

    const started = await post(
      "/link-social",
      {
        provider: "google",
        callbackURL: "/settings",
        errorCallbackURL: "/settings",
      },
      cookie,
    );
    expect(started.status).toBe(200);
    const { url } = (await started.json()) as { url: string };
    const state = new URL(url).searchParams.get("state")!;
    const finished = await auth.handler(
      new Request(
        `${env.WEB_ORIGIN}/api/auth/callback/google?code=test-code&state=${encodeURIComponent(state)}`,
        { headers: { cookie: `${cookie}; ${cookies(started)}` } },
      ),
    );
    expect(finished.headers.get("location")).toBe("/settings");
    expect(database.user).toHaveLength(1);
    expect(database.user[0]!.id).toBe(userId);
    expect(database.user[0]!.emailVerified).toBe(true);
    expect(database.account.some((account) => account.providerId === "google")).toBe(true);
    expect(database.account.some((account) => account.providerId === "credential")).toBe(true);
  });

  it("rejects linking when the Google email differs", async () => {
    const cookie = await registerEmail("reader@example.com");
    identity = { ...identity, email: "other@example.com" };
    const started = await post(
      "/link-social",
      {
        provider: "google",
        callbackURL: "/settings",
        errorCallbackURL: "/settings",
      },
      cookie,
    );
    const { url } = (await started.json()) as { url: string };
    const state = new URL(url).searchParams.get("state")!;
    const finished = await auth.handler(
      new Request(
        `${env.WEB_ORIGIN}/api/auth/callback/google?code=test-code&state=${encodeURIComponent(state)}`,
        { headers: { cookie: `${cookie}; ${cookies(started)}` } },
      ),
    );
    expect(finished.headers.get("location")).toMatch(/error=/);
    expect(database.account.every((account) => account.providerId === "credential")).toBe(true);
  });
});

describe("account deletion", () => {
  async function remove(
    cookie: string,
    body: Record<string, unknown> = { confirmEmail: identity.email },
    origin = env.WEB_ORIGIN,
  ) {
    return fetch(accountURL, {
      method: "DELETE",
      headers: { cookie, origin, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  it("requires the current email and a fresh session before deleting files", async () => {
    const cookie = await registerGoogle();
    expect((await remove(cookie, { confirmEmail: "wrong@example.com" })).status).toBe(400);
    database.session[0]!.createdAt = new Date(Date.now() - 301_000);
    const expired = await remove(cookie);
    expect(expired.status).toBe(403);
    expect(await expired.json()).toMatchObject({ error: { code: "REAUTH_REQUIRED" } });
    expect(deleteFiles).not.toHaveBeenCalled();
  });

  it("rejects a foreign origin", async () => {
    const cookie = await registerGoogle();
    expect((await remove(cookie, { confirmEmail: identity.email }, "https://attacker.example")).status).toBe(403);
    expect(deleteFiles).not.toHaveBeenCalled();
  });

  it("deletes the right user's files and signs out after explicit confirmation", async () => {
    const cookie = await registerGoogle();
    const id = database.user[0]!.id;
    const response = await remove(cookie);
    expect(response.status).toBe(204);
    expect(deleteFiles).toHaveBeenCalledWith(id);
    // Second pass runs only after the User row is gone, catching in-flight uploads (D112)
    expect(sweepFiles).toHaveBeenCalledWith(id);
    expect(sweepFiles.mock.invocationCallOrder[0]).toBeGreaterThan(deleteFiles.mock.invocationCallOrder[0]!);
    // Third pass is queued for after any presigned upload link has expired
    expect(scheduleSweep).toHaveBeenCalledWith(id);
    expect(database.user).toHaveLength(0);
    expect(database.session).toHaveLength(0);
  });

  it("deletes a password account when the password is confirmed", async () => {
    const cookie = await registerEmail();
    const id = database.user[0]!.id;
    const response = await remove(cookie, {
      confirmEmail: "reader@example.com",
      password: "password123",
    });
    expect(response.status).toBe(204);
    expect(deleteFiles).toHaveBeenCalledWith(id);
    expect(database.user).toHaveLength(0);
  });
});
