// @vitest-environment node
import { describe, expect, it } from "vitest";
import { highlightAt, swipeTurn } from "@/components/reader/pdf-gestures";

describe("swipeTurn", () => {
  it("turns forward on a left swipe and back on a right swipe", () => {
    expect(swipeTurn(-120, 10, 200)).toBe(1);
    expect(swipeTurn(120, -10, 200)).toBe(-1);
  });

  it("ignores taps, scrolls, diagonals and slow drags", () => {
    expect(swipeTurn(-20, 0, 100)).toBe(0);
    expect(swipeTurn(-60, 300, 200)).toBe(0);
    expect(swipeTurn(-100, 90, 200)).toBe(0);
    expect(swipeTurn(-200, 0, 1500)).toBe(0);
  });
});

describe("highlightAt", () => {
  const rect = { x: 0.1, y: 0.1, w: 0.3, h: 0.02 };
  const highlights = [
    { id: "first", position: { rects: [rect, { ...rect, y: 0.12 }] } },
    { id: "second", position: { rects: [{ ...rect, x: 0.3 }] } },
    { id: "no-rects", position: {} },
  ];

  it("finds the tapped line and prefers the newest highlight", () => {
    expect(highlightAt(highlights, 0.2, 0.13)).toEqual({ id: "first", rect: { ...rect, y: 0.12 } });
    expect(highlightAt(highlights, 0.35, 0.11)?.id).toBe("second");
  });

  it("allows a little slop and nothing more", () => {
    expect(highlightAt(highlights, 0.2, 0.095)).toBeNull();
    expect(highlightAt(highlights, 0.2, 0.095, 0.01, 0.01)?.id).toBe("first");
    expect(highlightAt(highlights, 0.9, 0.9, 0.01, 0.01)).toBeNull();
  });
});
