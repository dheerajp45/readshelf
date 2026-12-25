import { afterEach, describe, expect, it, vi } from "vitest";
import { EMAIL_NOT_VERIFIED_MESSAGE, api } from "@/lib/api";
import { authErrorMessage } from "@/lib/auth-client";

function respond(status: number, body: string) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(body, { status })),
  );
}

describe("account messages", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends new email accounts to Google", () => {
    expect(authErrorMessage({ code: "EMAIL_PASSWORD_SIGN_UP_DISABLED", status: 400 })).toMatch(
      /Continue with Google/,
    );
  });

  it("explains a sleeping server, but keeps known 503 reasons", () => {
    expect(authErrorMessage({ status: 502 })).toMatch(/waking up/);
    expect(authErrorMessage({ status: 503, code: "GOOGLE_NOT_CONFIGURED" })).toMatch(
      /not available yet/,
    );
  });

  it("points an unverified email at Connect Google", async () => {
    respond(403, JSON.stringify({ error: { code: "EMAIL_NOT_VERIFIED", message: "old" } }));
    await expect(api("/books/upload-request")).rejects.toMatchObject({
      status: 403,
      code: "EMAIL_NOT_VERIFIED",
      message: EMAIL_NOT_VERIFIED_MESSAGE,
    });
  });

  it("turns a gateway page into a waking message and keeps API messages", async () => {
    respond(502, "<html>Bad gateway</html>");
    await expect(api("/me")).rejects.toMatchObject({ status: 502, message: /waking up/ });
    respond(503, JSON.stringify({ error: { code: "STORAGE", message: "Storage is off." } }));
    await expect(api("/me")).rejects.toMatchObject({ message: "Storage is off." });
  });
});
