import { Router } from "express";
import { z } from "zod";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../auth.js";
import { AppError } from "../errors.js";
import { requireSession } from "../middleware/session.js";
import { sensitiveLimiter } from "../middleware/rate-limit.js";
import { env } from "../env.js";
import { FRESH_SESSION_SECONDS } from "../auth-policy.js";

export const accountRouter = Router();
accountRouter.use(requireSession);

// ---------- DELETE /account — self-serve account deletion (D094) ----------
// Recent Google session + explicit email confirmation; Better Auth repeats the freshness check.

const deleteBody = z.object({ confirmEmail: z.email() });

accountRouter.delete("/", sensitiveLimiter, async (req, res) => {
  if (req.get("origin") !== env.WEB_ORIGIN) {
    throw new AppError(403, "INVALID_ORIGIN", "Delete your account from Readshelf Settings.");
  }
  const { confirmEmail } = deleteBody.parse(req.body);
  const session = req.auth!;
  if (confirmEmail.toLowerCase() !== session.user.email.toLowerCase()) {
    throw new AppError(400, "EMAIL_MISMATCH", "Enter the email of the account you are deleting.");
  }
  if (Date.now() - new Date(session.session.createdAt).getTime() >= FRESH_SESSION_SECONDS * 1000) {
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

  // Clear the session cookie in this browser too (both dev and secure prod names)
  res.clearCookie("better-auth.session_token", { path: "/" });
  res.clearCookie("__Secure-better-auth.session_token", { path: "/", secure: true });
  res.status(204).end();
});
