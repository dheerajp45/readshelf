import { APIError } from "better-auth/api";

export const TOS_VERSION = "2026-12-08";
export const FRESH_SESSION_SECONDS = 5 * 60;

export function validateGoogleIdentity(provider: string | undefined, emailVerified: unknown) {
  if (provider !== "google" || emailVerified !== true) {
    return {
      error: "GOOGLE_EMAIL_NOT_VERIFIED",
      errorDescription: "Sign in with a Google account that has a verified email address.",
    };
  }
}

export function requireTermsAcceptance(value: unknown): void {
  if (value !== true) {
    throw new APIError("BAD_REQUEST", {
      code: "TERMS_REQUIRED",
      message: "Agree to the terms on Create account before continuing with Google.",
    });
  }
}

export function requireSameGoogleUser(expectedUserId: unknown, userId: string): void {
  if (typeof expectedUserId === "string" && expectedUserId !== userId) {
    throw new APIError("FORBIDDEN", {
      code: "ACCOUNT_MISMATCH",
      message: "Choose the Google account you were already signed in with.",
    });
  }
}
