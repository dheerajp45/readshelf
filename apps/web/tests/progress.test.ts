import { describe, expect, it } from "vitest";
import {
  formatPlaceLabel,
  percentFromPosition,
  positionFromUnknown,
} from "@/lib/progress";

describe("percentFromPosition", () => {
  it("tracks PDF page as live %", () => {
    expect(percentFromPosition({ position: { page: 5 }, totalPages: 10 })).toBe(50);
    expect(percentFromPosition({ position: { page: 1 }, totalPages: 100 })).toBe(1);
  });

  it("tracks EPUB chapter offset against spine char counts", () => {
    const spineCharCounts = [100, 100, 100];
    expect(
      percentFromPosition({
        position: { spineIndex: 1, charOffset: 50 },
        totalPages: null,
        spineCharCounts,
        totalChars: 300,
      }),
    ).toBe(50);
  });
});

describe("formatPlaceLabel / positionFromUnknown", () => {
  it("labels PDF and EPUB places", () => {
    expect(formatPlaceLabel({ page: 12 })).toBe("Page 12");
    expect(formatPlaceLabel({ spineIndex: 2, charOffset: 0 })).toBe("Chapter 3");
    expect(formatPlaceLabel(null)).toBe("Saved place");
  });

  it("parses unknown positions safely", () => {
    expect(positionFromUnknown({ page: 3 })).toEqual({ page: 3 });
    expect(positionFromUnknown({ spineIndex: 0, charOffset: 10, cfi: "epubcfi(/6/2)" })).toEqual({
      spineIndex: 0,
      charOffset: 10,
      cfi: "epubcfi(/6/2)",
    });
    expect(positionFromUnknown("nope")).toBeNull();
  });
});
