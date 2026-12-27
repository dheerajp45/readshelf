import { describe, expect, it } from "vitest";
import {
  goalCountLabel,
  goalPaceLabel,
  goalPercent,
  goalTargetError,
  parseGoalTarget,
} from "../src/lib/reading-goal";

describe("goal wording", () => {
  it("reads like the approved example", () => {
    expect(goalCountLabel({ kind: "books", target: 24 }, 9, 2027)).toBe("9 of 24 books in 2027");
    expect(goalCountLabel({ kind: "hours", target: 1500 }, 31.5, 2027)).toBe(
      "31.5 of 1,500 hours in 2027",
    );
    expect(goalCountLabel({ kind: "books", target: 1 }, 0, 2027)).toBe("0 of 1 book in 2027");
  });

  it("stays gentle about the pace", () => {
    expect(goalPaceLabel({ done: 9, status: "on_track", behind: 0 })).toBe("On track");
    expect(goalPaceLabel({ done: 9, status: "behind", behind: 2 })).toBe("2 behind");
    expect(goalPaceLabel({ done: 24, status: "reached", behind: 0 })).toBe("Goal reached");
  });
});

describe("goalPercent", () => {
  it("fills the bar only when the goal is reached", () => {
    expect(goalPercent({ kind: "books", target: 24 }, 9)).toBe(37);
    expect(goalPercent({ kind: "hours", target: 1000 }, 999.9)).toBe(99);
    expect(goalPercent({ kind: "books", target: 24 }, 30)).toBe(100);
    expect(goalPercent({ kind: "books", target: 24 }, 0)).toBe(0);
  });
});

describe("parseGoalTarget", () => {
  it("accepts whole numbers within the limits", () => {
    expect(parseGoalTarget("books", " 24 ")).toBe(24);
    expect(parseGoalTarget("books", "1,000")).toBe(1000);
    expect(parseGoalTarget("hours", "8760")).toBe(8760);
  });

  it("refuses everything else and says why", () => {
    for (const text of ["", "0", "-3", "2.5", "ten", "1001"]) {
      expect(parseGoalTarget("books", text)).toBeNull();
    }
    expect(parseGoalTarget("hours", "8761")).toBeNull();
    expect(goalTargetError("books")).toBe("Enter a whole number from 1 to 1,000.");
  });
});
