// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  DESKTOP_CANVAS_LIMITS,
  PHONE_CANVAS_LIMITS,
  canvasBitmap,
  canvasLimitsFor,
  releaseCanvas,
} from "@/components/reader/pdf-canvas";
import { onScreenPages, pagesToMount } from "@/components/reader/pdf-scroll";

describe("canvas limits", () => {
  it("uses the small limits for touch devices and small screens", () => {
    expect(canvasLimitsFor(true, 1200)).toBe(PHONE_CANVAS_LIMITS);
    expect(canvasLimitsFor(false, 390)).toBe(PHONE_CANVAS_LIMITS);
    expect(canvasLimitsFor(false, 1080)).toBe(DESKTOP_CANVAS_LIMITS);
  });

  it("keeps device pixels while they fit", () => {
    expect(canvasBitmap(300, 400, 2, 5_242_880)).toEqual({
      width: 600,
      height: 800,
      outputScale: 2,
    });
  });

  it.each([
    [1836, 2376, 3, PHONE_CANVAS_LIMITS.page],
    [1836, 2376, 3, DESKTOP_CANVAS_LIMITS.page],
    [15_000, 15_000, 1, DESKTOP_CANVAS_LIMITS.page],
    [200, 60_000, 2, PHONE_CANVAS_LIMITS.page],
  ])("caps %ix%i at ratio %i to %i pixels", (width, height, ratio, max) => {
    const bitmap = canvasBitmap(width, height, ratio, max);
    expect(bitmap.width * bitmap.height).toBeLessThanOrEqual(max);
    expect(Math.max(bitmap.width, bitmap.height)).toBeLessThanOrEqual(16_384);
    expect(bitmap.width / bitmap.height).toBeCloseTo(width / height, 1);
  });

  it("releases a bitmap by emptying it", () => {
    const canvas = { width: 500, height: 500 };
    releaseCanvas(canvas);
    expect(canvas).toEqual({ width: 0, height: 0 });
  });
});

describe("pagesToMount", () => {
  const plan = (over: Partial<Parameters<typeof pagesToMount>[0]>) =>
    [
      ...pagesToMount({
        page: 10,
        visible: [],
        pageCount: 40,
        budget: 100,
        pixelsFor: () => 1,
        ...over,
      }),
    ].toSorted((a, b) => a - b);

  it("keeps five pages each side when they are cheap", () => {
    expect(plan({})).toEqual([5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
    expect(plan({ page: 1 })).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("keeps only the nearest pages when each one is expensive", () => {
    expect(plan({ pixelsFor: () => 34 })).toEqual([10, 11]);
    expect(plan({ pixelsFor: () => 33 })).toEqual([9, 10, 11]);
  });

  it("always mounts what is on screen, wherever the current page is", () => {
    expect(plan({ visible: [30, 31], pixelsFor: () => 60 })).toEqual([10, 30, 31]);
  });

  it("skips one oversized neighbour but keeps the others", () => {
    expect(plan({ window: 2, pixelsFor: (n) => (n === 11 ? 1000 : 1) })).toEqual([8, 9, 10, 12]);
  });

  it("ignores pages outside the book", () => {
    expect(onScreenPages(2, [0, 2, 3, 99], 5)).toEqual([2, 3]);
  });
});
