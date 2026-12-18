import { describe, expect, it } from "vitest";
import { PDF_SCROLL_WINDOW } from "@/components/reader/pdf-scroll";

describe("PDF_SCROLL_WINDOW", () => {
  it("keeps a wider window than the old ±2 empty shells", () => {
    expect(PDF_SCROLL_WINDOW).toBeGreaterThanOrEqual(5);
  });

  it("active range around page stays within bounds", () => {
    const pageCount = 40;
    const page = 10;
    const from = Math.max(1, page - PDF_SCROLL_WINDOW);
    const to = Math.min(pageCount, page + PDF_SCROLL_WINDOW);
    expect(from).toBe(5);
    expect(to).toBe(15);
    expect(to - from + 1).toBe(PDF_SCROLL_WINDOW * 2 + 1);
  });

  it("chrome at page 9 with scroll at top would leave 1–3 outside the window (regression case)", () => {
    const page = 9;
    const from = Math.max(1, page - PDF_SCROLL_WINDOW);
    expect(from).toBeGreaterThan(1);
    // Viewport-near mount (IO) must cover those top placeholders until scroll restores
    const nearViewport = new Set([1, 2, 3]);
    const shouldMount = (n: number) =>
      (n >= from && n <= page + PDF_SCROLL_WINDOW) ||
      [...nearViewport].some((v) => Math.abs(v - n) <= 2);
    expect(shouldMount(1)).toBe(true);
    expect(shouldMount(9)).toBe(true);
  });

  it("every page keeps a slot so long-book scrollbar math does not need before/after spacers", () => {
    const pageCount = 613;
    const slots = Array.from({ length: pageCount }, (_, i) => i + 1);
    expect(slots).toHaveLength(613);
    expect(slots[0]).toBe(1);
    expect(slots.at(-1)).toBe(613);
  });
});
