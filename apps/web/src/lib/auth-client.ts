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

export const { useSession, signOut } = authClient;

/** Turn Better Auth error codes into plain sentences (ui-design skill: say what to do next). */
export function authErrorMessage(
  error: {
    code?: string;
    message?: string;
    status?: number;
    statusText?: string;
  } | null,
): string {
  if (!error) {
    return "Something went wrong. Try again.";
  }
  if (error.status === 429) {
    return "Too many attempts. Wait a minute and try again.";
  }
  // better-fetch can return a captured network failure instead of throwing.
  if (
    error.status === 0 ||
    error.statusText === "Fetch Error" ||
    /fetch related error|failed to fetch|networkerror/i.test(error.message ?? "")
  ) {
    return "Couldn't reach Google sign-in. Check your connection and try again.";
  }
  switch (error.code?.toLowerCase()) {
    case "signup_disabled":
    case "sign_up_disabled":
      return "No Readshelf account was found. Choose Create an account to get started.";
    case "access_denied":
      return "Google sign-in was cancelled. Try again when you're ready.";
    case "account_not_linked":
    case "account not linked":
      return "This email belongs to an account that couldn't be linked. Contact support.";
    case "account_disabled":
      return "This account has been disabled. Contact support.";
    case "account_mismatch":
      return "Choose the Google account you were already signed in with.";
    case "google_email_not_verified":
      return "Google hasn't verified this email address. Verify it with Google before signing in.";
    case "terms_required":
      return "Agree to the terms on Create account before continuing with Google.";
    case "google_not_configured":
      return "Google sign-in is not available yet. Try again later.";
    default:
      // Better Auth sometimes surfaces our APIError message without a stable code.
      if (error.message?.trim()) {
        return error.message.trim();
      }
      return "Google sign-in couldn't be completed. Try again.";
  }
}
