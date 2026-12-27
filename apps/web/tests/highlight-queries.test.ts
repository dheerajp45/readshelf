import { describe, expect, it } from "vitest";
import { safeAuthNext } from "@/lib/auth-navigation";
import { highlightListPath, openInBookHref, waitingCards } from "@/lib/highlight-queries";
import type { ReviewCard, ReviewFrequency } from "@/lib/highlight-queries";

const NO_FILTERS = { search: "", color: null, bookId: null, favourite: false } as const;

function card(id: string, extra: Partial<ReviewCard> = {}, reviewFrequency: ReviewFrequency = "normal"): ReviewCard {
  return {
    id,
    bookId: "book",
    position: { page: 1 },
    textSnapshot: id,
    color: "yellow",
    createdAt: "2026-12-20T00:00:00Z",
    favourite: false,
    kept: false,
    notes: [],
    book: { id: "book", title: "Book", author: null, reviewFrequency },
    ...extra,
  };
}

describe("today's highlights", () => {
  it("shows only cards still to go through, in the server's order", () => {
    const cards = [
      card("kept", { kept: true }),
      card("first"),
      card("discarded", { discarded: true }),
      card("less", {}, "less"),
      card("never", {}, "never"),
      card("last", { favourite: true }),
    ];
    const review = { date: "2026-12-27", hasHighlights: true, pickedCount: 6, cards };
    expect(waitingCards(review).map(({ id }) => id)).toEqual(["first", "less", "last"]);
  });
});

describe("highlight addresses", () => {
  it("sends only the filters in use, safely encoded", () => {
    expect(highlightListPath(NO_FILTERS, null)).toBe("/highlights");
    expect(highlightListPath({ ...NO_FILTERS, search: "a&b 100%" }, null)).toBe(
      "/highlights?q=a%26b+100%25",
    );
    expect(
      highlightListPath({ search: "", color: "blue", bookId: "b1", favourite: true }, "next"),
    ).toBe("/highlights?color=blue&bookId=b1&favourite=true&cursor=next");
  });

  it("opens the book at the passage, also after signing in", () => {
    const href = openInBookHref({ id: "h1", bookId: "b1" });
    expect(href).toBe("/read/b1?highlight=h1");
    expect(safeAuthNext(href)).toBe(href);
    expect(safeAuthNext("/highlights")).toBe("/highlights");
  });
});
