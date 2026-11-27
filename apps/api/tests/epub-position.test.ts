import { describe, expect, it } from "vitest";
import { epubPercentToPosition, isBehind } from "../src/services/epub-position.js";

describe("epubPercentToPosition", () => {
  it("maps 0% to the start", () => {
    expect(epubPercentToPosition(0, [100, 100], 200)).toEqual({ spineIndex: 0, charOffset: 0 });
  });

  it("maps 50% into the second spine item", () => {
    expect(epubPercentToPosition(50, [100, 100], 200)).toEqual({ spineIndex: 1, charOffset: 0 });
  });

  it("maps 100% to the end of the last item", () => {
    expect(epubPercentToPosition(100, [100, 100], 200)).toEqual({ spineIndex: 1, charOffset: 100 });
  });
});

describe("isBehind", () => {
  it("compares PDF pages", () => {
    expect(isBehind({ page: 10 }, { page: 20 })).toBe(true);
    expect(isBehind({ page: 20 }, { page: 10 })).toBe(false);
  });
});
