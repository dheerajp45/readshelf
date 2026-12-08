import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AddressInfo } from "node:net";
import express from "express";

const { database, deleteFiles } = vi.hoisted(() => ({
  database: { user: [], session: [], account: [], verification: [] } as Record<
    "user" | "session" | "account" | "verification",
    Array<Record<string, unknown>>
  >,
  deleteFiles: vi.fn(),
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
    },
  },
}));
vi.mock("../src/services/books.js", () => ({ deleteAllUserObjects: deleteFiles }));
vi.mock("better-auth/adapters/prisma", async () => {
  const { memoryAdapter } = await import("better-auth/adapters/memory");
  return { prismaAdapter: () => memoryAdapter(database) };
});

import { auth } from "../src/auth.js";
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

function post(path: string, body: Record<string, unknown>, cookie = "", origin = env.WEB_ORIGIN) {
  return auth.handler(
    new Request(`${env.WEB_ORIGIN}/api/auth${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", origin, cookie },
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

async function register() {
  const response = await finish(await start(true));
  expect(response.headers.get("location")).toBe("/library");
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
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

describe("Google-only authentication", () => {
  it("registers with consent and preserves the user ID on returning sign-in", async () => {
    await register();
    expect(database.user).toHaveLength(1);
    const user = database.user[0]!;
    expect(user.emailVerified).toBe(true);
    expect(user.tosVersion).toBe("2026-12-08");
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
    await register();
    database.user[0]!.disabledAt = new Date();
    const sessions = database.session.length;
    const response = await finish(await start());
    expect(response.headers.get("location")).toContain("ACCOUNT_DISABLED");
    expect(database.session).toHaveLength(sessions);
  });

  it("does not switch identities during deletion reauthentication", async () => {
    const originalCookie = await register();
    const originalUser = database.user[0]!.id;
    identity = { ...identity, id: "other-google-user", email: "other@example.com" };
    await register();
    const response = await finish(
      await start(false, originalCookie, { purpose: "delete-account" }),
    );
    expect(response.headers.get("location")).toContain("ACCOUNT_MISMATCH");
    expect(database.user.some((user) => user.id === originalUser)).toBe(true);
    expect(deleteFiles).not.toHaveBeenCalled();
  });

  it("links a verified existing email without changing its user ID", async () => {
    await register();
    const id = database.user[0]!.id;
    database.account.length = 0;
    await finish(await start());
    expect(database.user).toHaveLength(1);
    expect(database.account[0]!.userId).toBe(id);
  });

  it("does not auto-link an unverified existing account", async () => {
    await register();
    database.user[0]!.emailVerified = false;
    database.account.length = 0;
    const response = await finish(await start());
    expect(response.headers.get("location")).toContain("account_not_linked");
    expect(database.account).toHaveLength(0);
  });

  it.each([
    "/sign-in/email",
    "/sign-up/email",
    "/request-password-reset",
    "/reset-password",
    "/change-password",
    "/send-verification-email",
    "/delete-user",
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

describe("account deletion", () => {
  async function remove(cookie: string, email = identity.email, origin = env.WEB_ORIGIN) {
    return fetch(accountURL, {
      method: "DELETE",
      headers: { cookie, origin, "Content-Type": "application/json" },
      body: JSON.stringify({ confirmEmail: email }),
    });
  }

  it("requires the current email and a fresh session before deleting files", async () => {
    const cookie = await register();
    expect((await remove(cookie, "wrong@example.com")).status).toBe(400);
    database.session[0]!.createdAt = new Date(Date.now() - 301_000);
    const expired = await remove(cookie);
    expect(expired.status).toBe(403);
    expect(await expired.json()).toMatchObject({ error: { code: "REAUTH_REQUIRED" } });
    expect(deleteFiles).not.toHaveBeenCalled();
  });

  it("rejects a foreign origin", async () => {
    const cookie = await register();
    expect((await remove(cookie, identity.email, "https://attacker.example")).status).toBe(403);
    expect(deleteFiles).not.toHaveBeenCalled();
  });

  it("deletes the right user's files and signs out after explicit confirmation", async () => {
    const cookie = await register();
    const id = database.user[0]!.id;
    const response = await remove(cookie);
    expect(response.status).toBe(204);
    expect(deleteFiles).toHaveBeenCalledWith(id);
    expect(database.user).toHaveLength(0);
    expect(database.session).toHaveLength(0);
  });
});
