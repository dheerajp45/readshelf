import { describe, expect, it } from "vitest";
import { safeAuthNext } from "../src/lib/auth-navigation";

describe("OAuth return destinations", () => {
  it.each([
    null,
    "https://evil.example",
    "//evil.example",
    String.raw`/\evil.example`,
    "/\tevil.example",
    "/api/auth/sign-out",
    "/read/../../api/auth",
    "/sign-in",
  ])("rejects %s", (value) => {
    expect(safeAuthNext(value)).toBe("/home");
  });
  it.each(["/home", "/library", "/analytics", "/settings?deleteAccount=1", "/read/book-id#page=4"])(
    "preserves %s",
    (value) => {
      expect(safeAuthNext(value)).toBe(value);
    },
  );
});
