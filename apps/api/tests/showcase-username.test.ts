import { describe, expect, it } from "vitest";
import { AppError } from "../src/errors.js";
import {
  normalizeShowcaseUsername,
  parseShowcaseUsername,
} from "../src/services/showcase-username.js";

describe("showcase username", () => {
  it("normalizes case and trim", () => {
    expect(normalizeShowcaseUsername("  Ada_Lovelace ")).toBe("ada_lovelace");
  });

  it("accepts valid slugs", () => {
    expect(parseShowcaseUsername("reader_01")).toBe("reader_01");
  });

  it("rejects short or invalid", () => {
    expect(() => parseShowcaseUsername("ab")).toThrow(AppError);
    expect(() => parseShowcaseUsername("Bad-Name")).toThrow(AppError);
  });

  it("rejects reserved", () => {
    expect(() => parseShowcaseUsername("settings")).toThrow(AppError);
  });
});
