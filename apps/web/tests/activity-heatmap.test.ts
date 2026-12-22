import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ActivityHeatmap } from "../src/components/home/activity-heatmap";
import {
  activityDayKey,
  activitySummaryKey,
  invalidateActivityAfterTimezoneChange,
} from "../src/lib/activity-queries";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function daysFrom(from: string, count: number, seconds: (index: number) => number = () => 0) {
  const [y, m, d] = from.split("-").map(Number) as [number, number, number];
  return Array.from({ length: count }, (_, index) => ({
    date: new Date(Date.UTC(y, m - 1, d + index)).toISOString().slice(0, 10),
    seconds: seconds(index),
  }));
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function render(props: {
  days: Array<{ date: string; seconds: number }>;
  todayDate: string;
  selectedDate: string | null;
  onSelect: (date: string) => void;
}) {
  act(() => {
    root.render(createElement(ActivityHeatmap, props));
  });
}

function cell(date: string): HTMLButtonElement {
  const button = container.querySelector<HTMLButtonElement>(`button[data-date="${date}"]`);
  if (!button) {
    throw new Error(`Missing cell ${date}`);
  }
  return button;
}

describe("ActivityHeatmap", () => {
  const days = daysFrom("2025-12-21", 365, (index) => (index === 364 ? 30 : index === 363 ? 600 : 0));

  it("marks the account's today even when it differs from the browser date", () => {
    render({ days, todayDate: "2026-12-19", selectedDate: null, onSelect: vi.fn() });
    expect(cell("2026-12-19").getAttribute("aria-current")).toBe("date");
    const current = container.querySelectorAll('[aria-current="date"]');
    expect(current).toHaveLength(1);
  });

  it("labels sub-minute activity and has one tab stop", () => {
    render({ days, todayDate: "2026-12-20", selectedDate: null, onSelect: vi.fn() });
    expect(cell("2026-12-20").getAttribute("aria-label")).toBe(
      "20 December 2026: less than one minute",
    );
    expect(cell("2026-12-19").getAttribute("aria-label")).toBe("19 December 2026: 10 minutes");
    const tabbable = [...container.querySelectorAll("button[data-date]")].filter(
      (button) => button.getAttribute("tabindex") === "0",
    );
    expect(tabbable).toHaveLength(1);
    expect(tabbable[0]?.getAttribute("data-date")).toBe("2026-12-20");
  });

  it("moves focus with arrow keys without selecting, and selects with a click", () => {
    const onSelect = vi.fn();
    render({ days, todayDate: "2026-12-20", selectedDate: "2026-12-20", onSelect });
    const start = cell("2026-12-20");
    act(() => start.focus());
    act(() => {
      start.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
    });
    expect(document.activeElement).toBe(cell("2026-12-13"));
    expect(onSelect).not.toHaveBeenCalled();

    act(() => {
      cell("2026-12-13").dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }),
      );
    });
    expect(document.activeElement).toBe(cell("2026-12-12"));

    act(() => cell("2026-12-12").click());
    expect(onSelect).toHaveBeenCalledWith("2026-12-12");
  });

  it("clamps keyboard movement at the first date and keeps padding unfocusable", () => {
    const onSelect = vi.fn();
    render({ days, todayDate: "2026-12-20", selectedDate: "2025-12-21", onSelect });
    const first = cell("2025-12-21");
    act(() => first.focus());
    act(() => {
      first.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
    });
    expect(document.activeElement).toBe(first);
    for (const padding of container.querySelectorAll(".activity-heatmap-padding")) {
      expect(padding.getAttribute("aria-hidden")).toBe("true");
      expect(padding.tagName).toBe("SPAN");
    }
    expect(container.querySelectorAll("button[data-date]")).toHaveLength(365);
  });

  it("selects a valid date from the date input and ignores cleared or out-of-range values", () => {
    const onSelect = vi.fn();
    render({ days, todayDate: "2026-12-20", selectedDate: "2026-12-20", onSelect });
    const input = container.querySelector<HTMLInputElement>('input[type="date"]');
    expect(input).not.toBeNull();
    expect(container.querySelector(`label[for="${input!.id}"]`)?.textContent).toBe("Choose a day");
    expect(input!.min).toBe("2025-12-21");
    expect(input!.max).toBe("2026-12-20");

    const setValue = (value: string) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      act(() => {
        setter?.call(input, value);
        input!.dispatchEvent(new Event("input", { bubbles: true }));
      });
    };

    setValue("2026-03-01");
    expect(onSelect).toHaveBeenCalledWith("2026-03-01");
    onSelect.mockClear();
    setValue("");
    setValue("2024-01-01");
    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe("timezone invalidation", () => {
  it("invalidates the summary and every cached day detail", async () => {
    const client = new QueryClient();
    client.setQueryData(activitySummaryKey, { ok: true });
    client.setQueryData(activityDayKey("2026-12-19"), { ok: true });
    client.setQueryData(activityDayKey("2026-12-20"), { ok: true });

    invalidateActivityAfterTimezoneChange(client);
    await Promise.resolve();

    expect(client.getQueryState(activitySummaryKey)?.isInvalidated).toBe(true);
    expect(client.getQueryState(activityDayKey("2026-12-19"))?.isInvalidated).toBe(true);
    expect(client.getQueryState(activityDayKey("2026-12-20"))?.isInvalidated).toBe(true);
  });
});
