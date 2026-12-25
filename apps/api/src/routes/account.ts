import { Router } from "express";
import { z } from "zod";
import { APIError } from "better-auth/api";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../auth.js";
import { AppError } from "../errors.js";
import { requireSession, currentUser } from "../middleware/session.js";
import { mutationLimiter, sensitiveLimiter } from "../middleware/rate-limit.js";
import { browserLabel } from "../services/devices.js";
import { logSecurity } from "../services/security-log.js";
import { env } from "../env.js";
import { MIN_PASSWORD_LENGTH, isFreshSession } from "../auth-policy.js";
import { prisma } from "../db.js";

export const accountRouter = Router();
accountRouter.use(requireSession);

const setPasswordBody = z
  .object({
    newPassword: z.string().min(MIN_PASSWORD_LENGTH).max(128),
    confirmPassword: z.string().min(1).max(128),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

const deleteBody = z.object({
  confirmEmail: z.email(),
  /** Password-account alternative to a fresh Google reauth session. */
  password: z.string().min(1).max(128).optional(),
});

/** Credential + Google link state for Settings (derived from Account rows, not guesses). */
accountRouter.get("/auth-methods", async (req, res) => {
  const user = currentUser(req);
  const accounts = await prisma.account.findMany({
    where: { userId: user.id },
    select: { providerId: true, password: true },
  });
  const credential = accounts.find((account) => account.providerId === "credential");
  const hasGoogle = accounts.some((account) => account.providerId === "google");
  const hasPassword = Boolean(credential?.password);

  res.json({
    hasPassword,
    hasGoogle,
    canSetPassword: !hasPassword,
    canChangePassword: hasPassword,
    canConnectGoogle: !hasGoogle,
  });
});

// ---------- Signed-in browsers (D048): these are the real sessions, so ending one signs it out ----------

accountRouter.get("/sessions", async (req, res) => {
  const user = currentUser(req);
  const sessions = await prisma.session.findMany({
    where: { userId: user.id, expiresAt: { gt: new Date() } },
    orderBy: { updatedAt: "desc" },
    take: 100,
    select: { id: true, userAgent: true, createdAt: true, updatedAt: true },
  });
  res.setHeader("Cache-Control", "private, no-store");
  res.json({
    sessions: sessions.map((session) => ({
      id: session.id,
      label: browserLabel(session.userAgent),
      createdAt: session.createdAt,
      lastSeenAt: session.updatedAt,
      current: session.id === req.auth!.session.id,
    })),
  });
});

accountRouter.delete("/sessions/:id", mutationLimiter, async (req, res) => {
  const user = currentUser(req);
  const id = z.uuid().safeParse(req.params.id);
  if (id.success && id.data === req.auth!.session.id) {
    throw new AppError(400, "CURRENT_SESSION", "Use Sign out to leave this browser.");
  }
  const ended = id.success
    ? await prisma.session.deleteMany({ where: { id: id.data, userId: user.id } })
    : { count: 0 };
  if (ended.count === 0) {
    throw new AppError(404, "SESSION_NOT_FOUND", "That browser is already signed out.");
  }
  logSecurity("session_revoked", req);
  res.status(204).end();
});

/**
 * First password for Google-only (or other OAuth-only) accounts.
 * Requires a fresh session so a stolen long-lived cookie alone cannot set credentials.
 * Uses Better Auth's server-only setPassword (not a public /set-password route).
 */
accountRouter.post("/password", sensitiveLimiter, async (req, res) => {
  if (req.get("origin") !== env.WEB_ORIGIN) {
    throw new AppError(403, "INVALID_ORIGIN", "Set your password from Readshelf Settings.");
  }
  const session = req.auth!;
  if (!isFreshSession(session.session.createdAt)) {
    throw new AppError(
      403,
      "REAUTH_REQUIRED",
      "Sign in again before setting a password.",
    );
  }

  const { newPassword } = setPasswordBody.parse(req.body);

  try {
    await auth.api.setPassword({
      body: { newPassword },
      headers: fromNodeHeaders(req.headers),
    });
  } catch (error) {
    mapAuthPasswordError(error);
  }

  res.status(204).end();
});

// ---------- DELETE /account — self-serve account deletion (D094 / D106) ----------
// Fresh Google session, or the account password, plus typed email confirmation.

accountRouter.delete("/", sensitiveLimiter, async (req, res) => {
  if (req.get("origin") !== env.WEB_ORIGIN) {
    throw new AppError(403, "INVALID_ORIGIN", "Delete your account from Readshelf Settings.");
  }
  const { confirmEmail, password } = deleteBody.parse(req.body);
  const session = req.auth!;
  if (confirmEmail.toLowerCase() !== session.user.email.toLowerCase()) {
    throw new AppError(400, "EMAIL_MISMATCH", "Enter the email of the account you are deleting.");
  }

  if (password) {
    try {
      await auth.api.deleteUser({
        body: { password },
        headers: fromNodeHeaders(req.headers),
      });
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      const code = (error as { body?: { code?: string } }).body?.code;
      if (status === 400 || status === 401 || status === 403) {
        throw new AppError(
          403,
          code === "INVALID_PASSWORD" ? "INVALID_PASSWORD" : "REAUTH_REQUIRED",
          code === "INVALID_PASSWORD"
            ? "That password is incorrect."
            : "Confirm with your password or sign in again before deleting your account.",
        );
      }
      throw error;
    }
  } else {
    if (!isFreshSession(session.session.createdAt)) {
      throw new AppError(
        403,
        "REAUTH_REQUIRED",
        "Sign in with Google again before deleting your account.",
      );
    }

    try {
      await auth.api.deleteUser({
        body: {},
        headers: fromNodeHeaders(req.headers),
      });
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 400 || status === 401 || status === 403) {
        throw new AppError(
          403,
          "REAUTH_REQUIRED",
          "Sign in with Google again before deleting your account.",
        );
      }
      throw error;
    }
  }

  // Clear the session cookie in this browser too (both dev and secure prod names)
  res.clearCookie("better-auth.session_token", { path: "/" });
  res.clearCookie("__Secure-better-auth.session_token", { path: "/", secure: true });
  res.status(204).end();
});

function mapAuthPasswordError(error: unknown): never {
  if (error instanceof APIError) {
    const code = error.body?.code;
    if (code === "PASSWORD_ALREADY_SET") {
      throw new AppError(
        400,
        "PASSWORD_ALREADY_SET",
        "This account already has a password. Use Change password instead.",
      );
    }
    if (code === "PASSWORD_TOO_SHORT" || code === "PASSWORD_TOO_LONG") {
      throw new AppError(
        400,
        "WEAK_PASSWORD",
        `Use a password of at least ${MIN_PASSWORD_LENGTH} characters.`,
      );
    }
    if (error.statusCode === 401 || error.statusCode === 403) {
      throw new AppError(403, "REAUTH_REQUIRED", "Sign in again before setting a password.");
    }
  }
  const status = (error as { statusCode?: number }).statusCode;
  const code = (error as { body?: { code?: string } }).body?.code;
  if (code === "PASSWORD_ALREADY_SET") {
    throw new AppError(
      400,
      "PASSWORD_ALREADY_SET",
      "This account already has a password. Use Change password instead.",
    );
  }
  if (status === 400 || status === 401 || status === 403) {
    throw new AppError(
      status === 400 ? 400 : 403,
      code === "PASSWORD_ALREADY_SET" ? "PASSWORD_ALREADY_SET" : "REAUTH_REQUIRED",
      "Couldn't set a password. Sign in again and try once more.",
    );
  }
  throw error;
}
