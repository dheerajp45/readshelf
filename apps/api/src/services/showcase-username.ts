import { AppError } from "../errors.js";

/** Lowercase slug for `/u/:username` (D095). */
export const SHOWCASE_USERNAME_RE = /^[a-z0-9_]{3,32}$/;

const RESERVED = new Set([
  "api",
  "u",
  "settings",
  "library",
  "read",
  "sign-in",
  "sign-up",
  "admin",
  "www",
  "static",
  "health",
  "terms",
  "forgot-password",
  "reset-password",
  "me",
  "showcase",
  "public",
  "auth",
  "readshelf",
  "official",
  "support",
  "help",
  "contact",
  "security",
  "abuse",
  "privacy",
  "legal",
  "copyright",
  "dmca",
  "report",
  "moderator",
  "staff",
  "team",
  "root",
  "system",
  "billing",
  "home",
  "analytics",
  "about",
  "blog",
  "status",
  "webhooks",
]);

/** Also blocks look-alikes such as `readshelf_support`. */
const RESERVED_PART = /readshelf|(^|_)(admin|official|support|security|moderator|staff)(_|$)/;

export function normalizeShowcaseUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

/** Throws VALIDATION_ERROR / reserved. */
export function parseShowcaseUsername(raw: string): string {
  const username = normalizeShowcaseUsername(raw);
  if (!SHOWCASE_USERNAME_RE.test(username)) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Username must be 3–32 characters: lowercase letters, numbers, or underscores.",
    );
  }
  if (RESERVED.has(username) || RESERVED_PART.test(username)) {
    throw new AppError(400, "USERNAME_RESERVED", "That username isn't available.");
  }
  return username;
}
