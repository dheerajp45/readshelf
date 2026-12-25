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
    return "Couldn't reach sign-in. Check your connection and try again.";
  }
  switch (error.code?.toLowerCase()) {
    case "signup_disabled":
    case "sign_up_disabled":
      return "No Readshelf account was found. Choose Create an account to get started.";
    case "email_password_sign_up_disabled":
      return "New accounts use Google. Choose Continue with Google.";
    case "access_denied":
      return "Google sign-in was cancelled. Try again when you're ready.";
    case "account_not_linked":
    case "account not linked":
      return "This email already has a Readshelf account with a password. Sign in with that password, then connect Google in Settings. If you didn't create the account, use the contact on the Report page.";
    case "user_already_exists":
    case "user_already_exists_use_another_email":
      return "This email already has an account. Sign in instead.";
    case "invalid_email_or_password":
    case "invalid_password":
    case "invalid_email":
      return "Email or password is incorrect.";
    case "password_too_short":
    case "password_too_long":
      return "Use a password of at least 8 characters.";
    case "password_already_set":
      return "This account already has a password. Use Change password in Settings.";
    case "session_not_fresh":
    case "session_expired":
      return "Sign in again before changing security settings.";
    case "account_disabled":
      return "This account has been disabled.";
    case "account_mismatch":
      return "Choose the Google account you were already signed in with.";
    case "email_not_verified":
    case "google_email_not_verified":
      return "Google hasn't verified this email address. Verify it with Google before signing in.";
    case "terms_required":
      return "Agree to the terms on Create account before continuing.";
    case "google_not_configured":
      return "Google sign-in is not available yet. Try again later.";
    case "email_does_not_match":
    case "email_doesn't_match":
      return "Connect the Google account that uses the same email as your Readshelf account.";
    case "account_already_linked_to_different_user":
    case "social_account_already_linked":
      return "That Google account is already connected to a different Readshelf account.";
    case "unable_to_link_account":
      return "Google couldn't be connected. Try again.";
    default:
      if ((error.status ?? 0) >= 500) {
        return "The server is waking up or having trouble. Wait up to a minute, then try again.";
      }
      // Better Auth sometimes surfaces our APIError message without a stable code.
      if (error.message?.trim()) {
        if (/this account has been disabled/i.test(error.message)) {
          return "This account has been disabled.";
        }
        return error.message.trim();
      }
      return "Sign-in couldn't be completed. Try again.";
  }
}
