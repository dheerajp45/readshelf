import { describe, expect, it } from "vitest";
import { AppError } from "../src/errors.js";
import { assertHttpsWebhookUrl } from "../src/services/ssrf.js";

describe("assertHttpsWebhookUrl (D066)", () => {
  it("accepts https public hosts", () => {
    expect(assertHttpsWebhookUrl("https://hooks.example.com/path").hostname).toBe("hooks.example.com");
  });

  it("rejects http and localhost", () => {
    expect(() => assertHttpsWebhookUrl("http://example.com")).toThrow(AppError);
    expect(() => assertHttpsWebhookUrl("https://localhost/hook")).toThrow(AppError);
    expect(() => assertHttpsWebhookUrl("https://127.0.0.1/hook")).toThrow(AppError);
    expect(() => assertHttpsWebhookUrl("https://192.168.1.1/hook")).toThrow(AppError);
  });
});
