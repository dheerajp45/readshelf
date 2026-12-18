import { describe, expect, it } from "vitest";
import {
  applyProgressWrite,
  comparePositions,
  percentFromFurthest,
} from "../src/services/progress.js";

describe("comparePositions", () => {
  it("orders PDF pages", () => {
    expect(comparePositions({ page: 3 }, { page: 10 })).toBeLessThan(0);
    expect(comparePositions({ page: 10 }, { page: 10 })).toBe(0);
  });

  it("orders EPUB by spine then offset", () => {
    expect(comparePositions({ spineIndex: 0, charOffset: 50 }, { spineIndex: 1, charOffset: 0 })).toBeLessThan(0);
    expect(comparePositions({ spineIndex: 2, charOffset: 10 }, { spineIndex: 2, charOffset: 5 })).toBeGreaterThan(0);
  });
});

describe("percentFromFurthest", () => {
  it("uses page / totalPages for PDF", () => {
    expect(
      percentFromFurthest({ furthest: { page: 50 }, totalPages: 200, spineCharCounts: [], totalChars: null }),
    ).toBe(25);
  });

  it("sums spine chars for EPUB", () => {
    expect(
      percentFromFurthest({
        furthest: { spineIndex: 1, charOffset: 50 },
        totalPages: null,
        spineCharCounts: [100, 100, 100],
        totalChars: 300,
      }),
    ).toBe(50);
  });
});

describe("applyProgressWrite (D050)", () => {
  it("sets current on first write", () => {
    const result = applyProgressWrite({
      incoming: { page: 5 },
      intentional: false,
      existingCurrent: null,
      existingFurthest: null,
    });
    expect(result.current).toEqual({ page: 5 });
    expect(result.furthest).toEqual({ page: 5 });
    expect(result.skippedCurrent).toBe(false);
  });

  it("auto-save only moves current forward", () => {
    const result = applyProgressWrite({
      incoming: { page: 3 },
      intentional: false,
      existingCurrent: { page: 10 },
      existingFurthest: { page: 12 },
    });
    expect(result.current).toEqual({ page: 10 });
    expect(result.furthest).toEqual({ page: 12 });
    expect(result.skippedCurrent).toBe(true);
  });

  it("intentional Save moves current and furthest to the saved place", () => {
    const result = applyProgressWrite({
      incoming: { page: 3 },
      intentional: true,
      existingCurrent: { page: 10 },
      existingFurthest: { page: 12 },
    });
    expect(result.current).toEqual({ page: 3 });
    expect(result.furthest).toEqual({ page: 3 });
    expect(result.skippedCurrent).toBe(false);
  });

  it("intentional Save with preserveFurthest keeps the high-water mark", () => {
    const result = applyProgressWrite({
      incoming: { page: 3 },
      intentional: true,
      existingCurrent: { page: 10 },
      existingFurthest: { page: 12 },
      preserveFurthest: true,
    });
    expect(result.current).toEqual({ page: 3 });
    expect(result.furthest).toEqual({ page: 12 });
  });

  it("intentional Save ahead of furthest raises it even with preserveFurthest", () => {
    const result = applyProgressWrite({
      incoming: { page: 20 },
      intentional: true,
      existingCurrent: { page: 10 },
      existingFurthest: { page: 12 },
      preserveFurthest: true,
    });
    expect(result.current).toEqual({ page: 20 });
    expect(result.furthest).toEqual({ page: 20 });
  });

  it("auto-save raises furthest even when current is skipped", () => {
    const result = applyProgressWrite({
      incoming: { page: 15 },
      intentional: false,
      existingCurrent: { page: 10 },
      existingFurthest: { page: 12 },
    });
    expect(result.current).toEqual({ page: 15 });
    expect(result.furthest).toEqual({ page: 15 });
  });

  it("skim auto-save updates current but freezes furthest", () => {
    const result = applyProgressWrite({
      incoming: { page: 80 },
      intentional: false,
      existingCurrent: { page: 10 },
      existingFurthest: { page: 12 },
      raiseFurthest: false,
    });
    expect(result.current).toEqual({ page: 80 });
    expect(result.furthest).toEqual({ page: 12 });
  });

  it("intentional Save sets furthest even if raiseFurthest was false", () => {
    const result = applyProgressWrite({
      incoming: { page: 80 },
      intentional: true,
      existingCurrent: { page: 10 },
      existingFurthest: { page: 12 },
      raiseFurthest: false,
    });
    expect(result.current).toEqual({ page: 80 });
    expect(result.furthest).toEqual({ page: 80 });
  });

  it("auto-save at same spine+offset does not clobber a better CFI", () => {
    const result = applyProgressWrite({
      incoming: { spineIndex: 2, charOffset: 0, cfi: "epubcfi(/6/6!/4/2)" },
      intentional: false,
      existingCurrent: { spineIndex: 2, charOffset: 0, cfi: "epubcfi(/6/6!/4/42)" },
      existingFurthest: { spineIndex: 2, charOffset: 0, cfi: "epubcfi(/6/6!/4/42)" },
    });
    expect(result.skippedCurrent).toBe(true);
    expect(result.current).toEqual({
      spineIndex: 2,
      charOffset: 0,
      cfi: "epubcfi(/6/6!/4/42)",
    });
  });
});
