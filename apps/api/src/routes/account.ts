import { Router } from "express";
import { z } from "zod";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../auth.js";
import { AppError } from "../errors.js";
import { requireSession } from "../middleware/session.js";
import { sensitiveLimiter } from "../middleware/rate-limit.js";

export const accountRouter = Router();
accountRouter.use(requireSession);

// ---------- DELETE /account — self-serve account deletion (D094) ----------
// Password re-entry, rate limited like login. Better Auth checks the password, runs our
// beforeDelete hook (deletes storage objects), then deletes the User row (DB cascade) + sessions.

const deleteBody = z.object({ password: z.string().min(1, "Enter your password.") });

accountRouter.delete("/", sensitiveLimiter, async (req, res) => {
  const { password } = deleteBody.parse(req.body);

  try {
    await auth.api.deleteUser({
      body: { password },
      headers: fromNodeHeaders(req.headers),
    });
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 400 || status === 401 || status === 403) {
      throw new AppError(403, "INVALID_PASSWORD", "That password isn't right.");
    }
    throw error;
  }

  // Clear the session cookie in this browser too (both dev and secure prod names)
  res.clearCookie("better-auth.session_token", { path: "/" });
  res.clearCookie("__Secure-better-auth.session_token", { path: "/", secure: true });
  res.status(204).end();
});
