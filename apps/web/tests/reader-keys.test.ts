import { describe, expect, it } from "vitest";
import {
  isTypingTarget,
  pageTurnFor,
  scrollTargetFor,
  shouldIgnoreReaderKey,
} from "@/components/reader/reader-keys";

/**
 * Regression: arrow keys did nothing in the readers' scroll mode because the key
 * handler only ran for paged mode, and keys inside the EPUB iframe never reached it.
 */
describe("reader keyboard navigation", () => {
  const stage = { scrollTop: 400, scrollHeight: 2000, clientHeight: 700 };

  it("scrolls a line for arrow keys", () => {
    expect(scrollTargetFor("ArrowDown", stage)).toBe(480);
    expect(scrollTargetFor("ArrowUp", stage)).toBe(320);
  });

  it("scrolls almost a full viewport for page keys, keeping overlap", () => {
    const step = 700 - 60;
    expect(scrollTargetFor("PageDown", stage)).toBe(400 + step);
    expect(scrollTargetFor(" ", stage)).toBe(400 + step);
    expect(scrollTargetFor("PageUp", stage)).toBe(400 - step);
  });

  it("jumps to the extremes for Home and End", () => {
    expect(scrollTargetFor("Home", stage)).toBe(0);
    expect(scrollTargetFor("End", stage)).toBe(2000);
  });

  it("ignores unrelated keys", () => {
    expect(scrollTargetFor("a", stage)).toBeNull();
    expect(scrollTargetFor("ArrowRight", stage)).toBeNull();
  });

  it("turns pages only for horizontal/Page keys", () => {
    expect(pageTurnFor("ArrowRight")).toBe(1);
    expect(pageTurnFor("PageDown")).toBe(1);
    expect(pageTurnFor("ArrowLeft")).toBe(-1);
    expect(pageTurnFor("PageUp")).toBe(-1);
    expect(pageTurnFor("ArrowDown")).toBe(0);
  });

  it("does not hijack typing in inputs", () => {
    expect(isTypingTarget({ tagName: "INPUT" })).toBe(true);
    expect(isTypingTarget({ tagName: "TEXTAREA" })).toBe(true);
    expect(isTypingTarget({ tagName: "DIV" })).toBe(false);
    expect(isTypingTarget({ tagName: "DIV", isContentEditable: true })).toBe(true);
    expect(isTypingTarget(null)).toBe(false);
    expect(isTypingTarget(undefined)).toBe(false);
  });

  it("leaves Space and arrow keys to buttons, tabs, and open dialogs", () => {
    document.body.innerHTML =
      '<button><span id="icon">Save</span></button><div role="dialog"></div>';
    let ignored = false;
    const target = document.getElementById("icon")!;
    target.addEventListener("keydown", (event) => {
      ignored = shouldIgnoreReaderKey(event);
    });
    target.dispatchEvent(new KeyboardEvent("keydown", { key: " " }));
    expect(ignored).toBe(true);
    expect(shouldIgnoreReaderKey(new KeyboardEvent("keydown", { key: "ArrowDown" }))).toBe(true);
    document.body.innerHTML = "";
    expect(shouldIgnoreReaderKey(new KeyboardEvent("keydown", { key: "ArrowDown" }))).toBe(false);
    expect(
      shouldIgnoreReaderKey(new KeyboardEvent("keydown", { key: "ArrowDown", ctrlKey: true })),
    ).toBe(true);
  });

  it("swaps Left and Right in right-to-left books, but not the page keys", () => {
    expect(pageTurnFor("ArrowLeft", "rtl")).toBe(1);
    expect(pageTurnFor("ArrowRight", "rtl")).toBe(-1);
    expect(pageTurnFor("PageDown", "rtl")).toBe(1);
    expect(pageTurnFor("PageUp", "rtl")).toBe(-1);
  });

  it("keeps arrows working while a button is focused, but not in tabs or side panels", () => {
    document.body.innerHTML =
      '<button id="next">Next page</button><button id="tab" role="tab">Pages</button><aside><button id="panel">Go</button></aside>';
    const ignores = (id: string, key: string) => {
      let ignored = false;
      const target = document.getElementById(id)!;
      const listener = (event: KeyboardEvent) => {
        ignored = shouldIgnoreReaderKey(event);
      };
      target.addEventListener("keydown", listener, { once: true });
      target.dispatchEvent(new KeyboardEvent("keydown", { key }));
      return ignored;
    };
    expect(ignores("next", "ArrowRight")).toBe(false);
    expect(ignores("next", " ")).toBe(true);
    expect(ignores("next", "Enter")).toBe(true);
    expect(ignores("tab", "ArrowRight")).toBe(true);
    expect(ignores("panel", "ArrowDown")).toBe(true);
    document.body.innerHTML = "";
  });
});
