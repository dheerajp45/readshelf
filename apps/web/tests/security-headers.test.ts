import { describe, expect, it } from "vitest";
import {
  contentSecurityPolicy,
  DEFAULT_STORAGE_ORIGINS,
  parseStorageOrigins,
  securityHeaders,
} from "../security-headers";

const directive = (csp: string, name: string) =>
  csp.split("; ").find((part) => part.startsWith(`${name} `));

describe("security headers (F2)", () => {
  it("reads storage origins, drops paths and ignores anything that isn't an origin", () => {
    expect(
      parseStorageOrigins("https://abc.r2.cloudflarestorage.com/bucket, http://localhost:9000 https://*.example.com"),
    ).toEqual(["https://abc.r2.cloudflarestorage.com", "http://localhost:9000", "https://*.example.com"]);
    for (const bad of [undefined, "", "abc", "https:", "*", "'unsafe-eval'", "https://a.b;script-src *"]) {
      expect(parseStorageOrigins(bad)).toEqual([...DEFAULT_STORAGE_ORIGINS]);
    }
  });

  it("keeps production strict and lets storage serve only downloads and pictures", () => {
    const csp = contentSecurityPolicy({ storageOrigins: ["https://s.example"], isDev: false });
    expect(directive(csp, "script-src")).toBe("script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'");
    for (const rule of ["object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'"]) {
      expect(csp.split("; ")).toContain(rule);
    }
    const withStorage = csp.split("; ").filter((part) => part.includes("https://s.example"));
    expect(withStorage.map((part) => part.split(" ")[0])).toEqual(["img-src", "connect-src"]);
    expect(csp).not.toMatch(/localhost|'unsafe-eval'|ws:/);
  });

  it("sends HSTS only from production builds", () => {
    const has = (isDev: boolean) =>
      securityHeaders({ storageOrigins: [], isDev }).some((h) => h.key === "Strict-Transport-Security");
    expect(has(false)).toBe(true);
    expect(has(true)).toBe(false);
  });
});
