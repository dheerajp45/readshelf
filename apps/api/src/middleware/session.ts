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
export const requireSession: RequestHandler = async (req, res, next) => {
  // Nested routers each ask for a session; one check per request is enough.
  if (req.auth) {
    next();
    return;
  }
  try {
    const { headers, response: session } = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
      returnHeaders: true,
    });
    // Better Auth extends active sessions here; without the new cookie readers are signed out after 7 days.
    for (const cookie of headers.getSetCookie()) {
      res.append("set-cookie", cookie);
    }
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

/** For actions that need a confirmed email, such as webhooks (uploads don't, D117). Use after requireSession. */
export const requireVerifiedEmail: RequestHandler = (req, _res, next) => {
  if (!req.auth?.user.emailVerified) {
    next(
      new AppError(
        403,
        "EMAIL_NOT_VERIFIED",
        "Connect Google in Settings to confirm your email, then try again.",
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
