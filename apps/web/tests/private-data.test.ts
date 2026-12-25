import { beforeEach, describe, expect, it, vi } from "vitest";
import { requestSignOut } from "@/hooks/use-sign-out";
import {
  claimBrowserData,
  clearPrivateBrowserData,
  clearPrivateBrowserDataOnLeave,
} from "@/lib/private-data";

const signOut = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth-client", () => ({ authClient: { signOut } }));

function fill() {
  localStorage.setItem("readshelf:offline-timer", "{}");
  localStorage.setItem("readshelf.syncCursor", "9");
  localStorage.setItem("readshelf:library-sort", "title");
  localStorage.setItem("readshelf.deviceId", "device");
  localStorage.setItem("theme", "dark");
  localStorage.setItem("readshelf.unsavedPlace.book", "{}");
  localStorage.setItem("readshelf.lastPlace.book", "{}");
  sessionStorage.setItem("readshelf.noteDraft.book", "{}");
}

describe("private data in the browser", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    fill();
  });

  it("clears reading data and keeps browser preferences", () => {
    clearPrivateBrowserData();
    expect(Object.keys(localStorage).toSorted()).toEqual([
      "readshelf.deviceId",
      "readshelf:library-sort",
      "theme",
    ]);
    expect(sessionStorage.length).toBe(0);
  });

  it("clears a place that an open book saves while the page unloads", () => {
    const flush = () => localStorage.setItem("readshelf.unsavedPlace.book", "{}");
    window.addEventListener("pagehide", flush, { once: true });
    clearPrivateBrowserDataOnLeave();
    window.dispatchEvent(new Event("pagehide"));
    expect(localStorage.getItem("readshelf.unsavedPlace.book")).toBeNull();
  });

  it("clears it when a different account signs in, not for the same one", () => {
    claimBrowserData("a");
    claimBrowserData("a");
    expect(localStorage.getItem("readshelf.syncCursor")).toBe("9");
    claimBrowserData("b");
    expect(localStorage.getItem("readshelf.syncCursor")).toBeNull();
    expect(localStorage.getItem("readshelf.owner")).toBe("b");
  });
});

describe("sign-out request", () => {
  it("succeeds when the server ended the session or it was already gone", async () => {
    signOut.mockResolvedValueOnce({ data: { success: true }, error: null });
    expect(await requestSignOut()).toBe(true);
    signOut.mockResolvedValueOnce({ data: null, error: { status: 401 } });
    expect(await requestSignOut()).toBe(true);
  });

  it("fails on an outage or a lost connection", async () => {
    signOut.mockResolvedValueOnce({ data: null, error: { status: 502 } });
    expect(await requestSignOut()).toBe(false);
    signOut.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect(await requestSignOut()).toBe(false);
  });
});
