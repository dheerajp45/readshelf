import type { Request, RequestHandler } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../auth.js";
import type { AuthSession } from "../auth.js";
import { prisma } from "../db.js";
import { AppError } from "../errors.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- Express Request augmentation
  namespace Express {
    interface Request {
      auth?: AuthSession;
    }
  }
}

/**
 * Resolve the Better Auth session cookie → req.auth. 401 when not signed in.
 * Personal API keys (D098) are deferred post-V1 — browser session only for now.
 */
export const requireSession: RequestHandler = async (req, _res, next) => {
  try {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    if (!session) {
      throw new AppError(401, "UNAUTHENTICATED", "Please sign in.");
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { disabledAt: true },
    });
    if (!user || user.disabledAt) {
      throw new AppError(403, "ACCOUNT_DISABLED", "This account has been disabled.");
    }

    req.auth = session;
    next();
  } catch (error) {
    next(error);
  }
};

/** Soft verify gate (D041): uploads need a verified email. Use after requireSession. */
export const requireVerifiedEmail: RequestHandler = (req, _res, next) => {
  if (!req.auth?.user.emailVerified) {
    next(
      new AppError(
        403,
        "EMAIL_NOT_VERIFIED",
        "Verify your email with Google (sign in or connect Google in Settings) before uploading.",
      ),
    );
    return;
  }
  next();
};

/** Typed accessor for handlers that run after requireSession. */
export function currentUser(req: Request): AuthSession["user"] {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Please sign in.");
  }
  return req.auth.user;
}
