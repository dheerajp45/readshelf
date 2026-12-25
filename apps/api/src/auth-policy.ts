import { APIError } from "better-auth/api";

export const TOS_VERSION = "2026-12-25";
export const FRESH_SESSION_SECONDS = 5 * 60;
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_NAME_LENGTH = 100;

export function validateGoogleIdentity(provider: string | undefined, emailVerified: unknown) {
  if (provider !== "google" || emailVerified !== true) {
    return {
      error: "GOOGLE_EMAIL_NOT_VERIFIED",
      errorDescription: "Sign in with a Google account that has a verified email address.",
    };
  }
}

/** Only Google identities are gated; email sign-up is allowed unverified (D117). */
export function validateUserProvisioning(source: {
  method?: string;
  oauth?: { providerId?: string };
}, emailVerified: unknown) {
  if (source.method !== "oauth") {
    return;
  }
  return validateGoogleIdentity(source.oauth?.providerId, emailVerified);
}

export function requireTermsAcceptance(value: unknown): void {
  if (value !== true) {
    throw new APIError("BAD_REQUEST", {
      code: "TERMS_REQUIRED",
      message: "Agree to the terms on Create account before continuing.",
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

export function isFreshSession(createdAt: Date | string, now = Date.now()): boolean {
  return now - new Date(createdAt).getTime() < FRESH_SESSION_SECONDS * 1000;
}
