import { createAuthClient } from "better-auth/react";

/**
 * Better Auth browser client. Auth endpoints live at /api/auth on this same origin
 * (Next.js rewrite → Express, D080), so cookies are first-party and HTTP-only (D042).
 */
export const authClient = createAuthClient({
  baseURL:
    typeof window !== "undefined"
      ? window.location.origin
      : (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  basePath: "/api/auth",
});

export const { useSession, signIn, signUp, signOut } = authClient;

/** Turn Better Auth error codes into plain sentences (ui-design skill: say what to do next). */
export function authErrorMessage(error: { code?: string; message?: string; status?: number } | null): string {
  if (!error) {return "Something went wrong. Try again.";}
  if (error.status === 429) {return "Too many attempts. Wait a minute and try again.";}
  switch (error.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "That email and password don't match.";
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "An account with this email already exists. Try signing in.";
    case "PASSWORD_TOO_SHORT":
      return "Use at least 8 characters for your password.";
    case "PASSWORD_TOO_LONG":
      return "That password is too long (128 characters max).";
    case "INVALID_TOKEN":
      return "This link has expired or was already used. Ask for a new one.";
    case "ACCOUNT_DISABLED":
      return error.message ?? "This account has been disabled.";
    case "INVALID_PASSWORD":
      return "That password isn't right.";
    default:
      return error.message ?? "Something went wrong. Try again.";
  }
}
