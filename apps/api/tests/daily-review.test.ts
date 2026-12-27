import { describe, expect, it } from "vitest";

process.env.DATABASE_URL ??= "postgresql://unused:unused@localhost:5432/unused";
const { DAILY_REVIEW_SIZE, LESS_FACTOR, pickForReview, reviewOrderKey, reviewWeight } = await import(
  "../src/services/daily-review.js"
);
const { decodeCursor, encodeCursor, searchWords } = await import(
  "../src/services/highlight-search.js"
);
type Candidate = Parameters<typeof reviewWeight>[0];

const TODAY = "2026-12-27";
const make = (id: string, extra: Partial<Candidate> = {}): Candidate => ({
  id,
  lastShownOn: null,
  frequency: "normal",
  ...extra,
});
const many = (prefix: string, count: number, extra: Partial<Candidate> = {}) =>
  Array.from({ length: count }, (_, n) => make(`${prefix}${n}`, extra));

/** Repeatable random numbers (mulberry32), so the shares below never flake. */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state + 1_831_565_813) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Share of all picks that start with `prefix`, over many days. */
function shareOf(prefix: string, candidates: Array<Candidate>) {
  const random = seeded(7);
  const picks = Array.from({ length: 3000 }, () => pickForReview(candidates, TODAY, random)).flat();
  return picks.filter((id) => id.startsWith(prefix)).length / picks.length;
}

describe("daily review picking (D123)", () => {
  it("picks up to five different highlights", () => {
    const picked = pickForReview(many("a", 40), TODAY);
    expect(picked).toHaveLength(DAILY_REVIEW_SIZE);
    expect(new Set(picked).size).toBe(DAILY_REVIEW_SIZE);
    expect(pickForReview(many("a", 2), TODAY)).toHaveLength(2);
    expect(pickForReview([], TODAY)).toEqual([]);
  });

  it("gives each book its share of the highlights", () => {
    expect(shareOf("big", [...many("big", 300), ...many("small", 100)])).toBeCloseTo(0.75, 1);
  });

  it("makes a recently shown highlight much less likely, not impossible", () => {
    const mixed = [
      ...many("fresh", 50),
      ...many("recent", 50, { lastShownOn: "2026-12-26" }),
    ];
    expect(shareOf("recent", mixed)).toBeLessThan(0.01);
    expect(pickForReview(many("recent", 3, { lastShownOn: "2026-12-26" }), TODAY)).toHaveLength(3);
  });

  it("recovers the full chance after a month and copes with a day ahead", () => {
    const weight = (lastShownOn: string) => reviewWeight(make("a", { lastShownOn }), TODAY);
    expect(weight("2026-12-20")).toBeLessThan(weight("2026-12-10"));
    expect(weight("2026-11-27")).toBe(1);
    expect(weight("2025-01-01")).toBe(1);
    expect(weight("2026-12-28")).toBe(weight("2026-12-26"));
    expect(weight("2026-12-28")).toBeGreaterThan(0);
  });

  it("lowers books set to less and skips books set to never", () => {
    expect(reviewWeight(make("a", { frequency: "less" }), TODAY)).toBe(LESS_FACTOR);
    expect(pickForReview(many("no", 20, { frequency: "never" }), TODAY)).toEqual([]);
    const share = shareOf("less", [...many("less", 100, { frequency: "less" }), ...many("usual", 100)]);
    expect(share).toBeGreaterThan(0.15);
    expect(share).toBeLessThan(0.25);
  });

  it("orders cards the same way all day and differently the next", () => {
    const ids = ["a", "b", "c", "d", "e", "f"];
    const order = (day: string) =>
      ids.toSorted((a, b) => (reviewOrderKey(day, a) < reviewOrderKey(day, b) ? -1 : 1)).join("");
    expect(order(TODAY)).toBe(order(TODAY));
    expect(order(TODAY)).not.toBe(order("2026-12-28"));
  });
});

describe("highlight search (D125)", () => {
  it("splits words and escapes wildcards", () => {
    expect(searchWords("  quiet \n room ")).toEqual(["quiet", "room"]);
    expect(searchWords(String.raw`100% a_b c\d`)).toEqual([
      String.raw`100\%`,
      String.raw`a\_b`,
      String.raw`c\\d`,
    ]);
    expect(searchWords("")).toEqual([]);
    expect(searchWords("w ".repeat(50))).toHaveLength(10);
  });

  it("round-trips a cursor and refuses a broken one", () => {
    const row = { createdAt: new Date("2026-12-27T10:11:12.345Z"), id: crypto.randomUUID() };
    expect(decodeCursor(encodeCursor(row))).toEqual(row);
    for (const bad of ["", "nonsense", Buffer.from("2026-12-27|not-an-id").toString("base64url")]) {
      expect(() => decodeCursor(bad)).toThrow(/page isn't available/);
    }
  });
});
