import { describe, expect, it } from "vitest";
import {
  buildHeatmapCalendar,
  heatmapDayLabel,
  isCalendarDate,
  mondayIndex,
  nextHeatmapDate,
} from "../src/components/home/heatmap-calendar";

function range(from: string, count: number) {
  const days: Array<{ date: string; seconds: number }> = [];
  const [y, m, d] = from.split("-").map(Number) as [number, number, number];
  for (let i = 0; i < count; i++) {
    const date = new Date(Date.UTC(y, m - 1, d + i)).toISOString().slice(0, 10);
    days.push({ date, seconds: 0 });
  }
  return days;
}

describe("heatmap calendar layout", () => {
  it("uses Monday as the first row", () => {
    expect(mondayIndex("2026-12-21")).toBe(0);
    expect(mondayIndex("2026-12-20")).toBe(6);
  });

  it("pads the first week so a Thursday starts on the fourth row", () => {
    // 2026-01-01 is a Thursday.
    const calendar = buildHeatmapCalendar(range("2026-01-01", 10));
    expect(calendar.cells.slice(0, 3).every((cell) => cell.kind === "padding")).toBe(true);
    expect(calendar.cells[3]).toMatchObject({ kind: "day", date: "2026-01-01" });
    expect(calendar.cells.length % 7).toBe(0);
  });

  it("keeps week alignment across a year boundary and a leap day", () => {
    const calendar = buildHeatmapCalendar(range("2023-12-25", 80));
    const days = calendar.cells.filter((cell) => cell.kind === "day");
    expect(days).toHaveLength(80);
    expect(days.map((cell) => (cell.kind === "day" ? cell.date : ""))).toContain("2024-02-29");
    for (const [index, cell] of calendar.cells.entries()) {
      if (cell.kind === "day") {
        expect(index % 7).toBe(mondayIndex(cell.date));
      }
    }
    expect(calendar.monthLabels.map((label) => label.label)).toEqual(["Dec", "Jan", "Feb", "Mar"]);
  });

  it("contains exactly the provided dates as selectable days", () => {
    const days = range("2025-12-21", 365);
    const calendar = buildHeatmapCalendar(days);
    const selectable = calendar.cells.filter((cell) => cell.kind === "day");
    expect(selectable).toHaveLength(365);
  });
});

describe("heatmap labels", () => {
  it("describes no reading, sub-minute reading, and longer reading", () => {
    expect(heatmapDayLabel("2026-12-20", 0)).toBe("20 December 2026: no reading");
    expect(heatmapDayLabel("2026-12-20", 45)).toBe("20 December 2026: less than one minute");
    expect(heatmapDayLabel("2026-12-20", 60)).toBe("20 December 2026: 1 minute");
    expect(heatmapDayLabel("2026-12-20", 3 * 3600 + 5 * 60)).toBe("20 December 2026: 3 hours 5 minutes");
  });
});

describe("heatmap keyboard navigation", () => {
  const dates = range("2026-01-01", 30).map((day) => day.date);

  it("moves by day vertically and by week horizontally", () => {
    expect(nextHeatmapDate(dates, "2026-01-10", "ArrowUp")).toBe("2026-01-09");
    expect(nextHeatmapDate(dates, "2026-01-10", "ArrowDown")).toBe("2026-01-11");
    expect(nextHeatmapDate(dates, "2026-01-10", "ArrowLeft")).toBe("2026-01-03");
    expect(nextHeatmapDate(dates, "2026-01-10", "ArrowRight")).toBe("2026-01-17");
  });

  it("clamps at the first and last available dates", () => {
    expect(nextHeatmapDate(dates, dates[0]!, "ArrowUp")).toBe(dates[0]);
    expect(nextHeatmapDate(dates, dates[2]!, "ArrowLeft")).toBe(dates[0]);
    expect(nextHeatmapDate(dates, dates.at(-1)!, "ArrowDown")).toBe(dates.at(-1));
    expect(nextHeatmapDate(dates, dates[0]!, "End")).toBe(dates.at(-1));
    expect(nextHeatmapDate(dates, dates.at(-1)!, "Home")).toBe(dates[0]);
  });
});

describe("date input validation", () => {
  it("rejects impossible and malformed dates", () => {
    expect(isCalendarDate("2026-02-31")).toBe(false);
    expect(isCalendarDate("")).toBe(false);
    expect(isCalendarDate("2024-02-29")).toBe(true);
  });
});
