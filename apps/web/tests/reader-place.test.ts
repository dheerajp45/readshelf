import { describe, expect, it } from "vitest";
import { currentOutlineId, printedPage } from "@/components/reader/reader-place";

const outline = [
  { id: "front", label: "Front matter", depth: 0, page: 1 },
  { id: "one", label: "Chapter 1", depth: 0, page: 20 },
  { id: "one-a", label: "1.1", depth: 1, page: 20 },
  { id: "two", label: "Chapter 2", depth: 0, page: 180 },
  { id: "notes", label: "Notes", depth: 0 },
  { id: "three", label: "Chapter 3", depth: 0, page: 240 },
];

describe("current chapter in Contents", () => {
  it("marks the chapter you're inside, not only its first page", () => {
    expect(currentOutlineId(outline, 195)).toBe("two");
    expect(currentOutlineId(outline, 180)).toBe("two");
    expect(currentOutlineId(outline, 239)).toBe("two");
    expect(currentOutlineId(outline, 300)).toBe("three");
  });

  it("prefers the deepest entry when two start on the same page", () => {
    expect(currentOutlineId(outline, 25)).toBe("one-a");
  });

  it("marks nothing before the first entry or without page numbers", () => {
    expect(currentOutlineId(outline.slice(1), 5)).toBeNull();
    expect(currentOutlineId([{ id: "x", label: "X", depth: 0 }], 5)).toBeNull();
  });
});

describe("printed page numbers", () => {
  it("shows a printed number only when it differs", () => {
    const labels = ["i", "ii", "1", "2"];
    expect(printedPage(labels, 1)).toBe("i");
    expect(printedPage(labels, 3)).toBe("1");
    expect(printedPage(["1", "2"], 2)).toBeNull();
    expect(printedPage(null, 2)).toBeNull();
    expect(printedPage(["1", " "], 2)).toBeNull();
  });
});
