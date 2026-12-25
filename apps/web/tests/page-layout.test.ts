// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  effectivePageLayout,
  pdfSpreadPages,
  turnPdfPage,
} from "@/components/reader/page-layout";

describe("page layout helpers", () => {
  it("forces a single page below the spread width", () => {
    expect(effectivePageLayout("double", "pages", 899)).toBe("single");
    expect(effectivePageLayout("double", "pages", 900)).toBe("double");
    expect(effectivePageLayout("double", "scroll", 1200)).toBe("single");
  });

  it("pairs consecutive PDF pages and leaves an unpaired last page", () => {
    expect(pdfSpreadPages(1, 5, "single")).toEqual([1]);
    expect(pdfSpreadPages(2, 5, "double")).toEqual([1, 2]);
    expect(pdfSpreadPages(3, 5, "double")).toEqual([3, 4]);
    expect(pdfSpreadPages(5, 5, "double")).toEqual([5]);
  });

  it("turns PDF pages by spread without leaving the book", () => {
    expect(turnPdfPage(1, 5, "double", 1)).toBe(3);
    expect(turnPdfPage(3, 5, "double", -1)).toBe(1);
    expect(turnPdfPage(5, 5, "double", 1)).toBe(5);
    expect(turnPdfPage(2, 5, "single", 1)).toBe(3);
  });
});
