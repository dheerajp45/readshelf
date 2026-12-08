import { describe, expect, it } from "vitest";
import {
  isTypingTarget,
  pageTurnFor,
  scrollTargetFor,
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
});
