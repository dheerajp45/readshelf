"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { cn } from "@/lib/utils";
import {
  buildHeatmapCalendar,
  heatmapDayLabel,
  isCalendarDate,
  nextHeatmapDate,
} from "./heatmap-calendar";
import type { HeatmapDay, HeatmapNavigationKey } from "./heatmap-calendar";

export type { HeatmapDay };

function intensity(seconds: number): 0 | 1 | 2 | 3 | 4 {
  if (seconds <= 0) {
    return 0;
  }
  const minutes = seconds / 60;
  if (minutes < 15) {
    return 1;
  }
  if (minutes < 45) {
    return 2;
  }
  if (minutes < 120) {
    return 3;
  }
  return 4;
}

type ActivityHeatmapProps = {
  days: Array<HeatmapDay>;
  /** Calendar date of "today" in the account timezone, supplied by the server. */
  todayDate: string;
  selectedDate: string | null;
  onSelect: (date: string) => void;
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const NAVIGATION_KEYS = new Set<string>([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Home",
  "End",
]);

function scrollCellIntoView(scroller: HTMLElement, cell: HTMLElement) {
  const left = cell.offsetLeft;
  const right = left + cell.offsetWidth;
  if (left < scroller.scrollLeft) {
    scroller.scrollLeft = Math.max(0, left - 8);
  } else if (right > scroller.scrollLeft + scroller.clientWidth) {
    scroller.scrollLeft = right - scroller.clientWidth + 8;
  }
}

/** Calendar heatmap for the latest ~365 days (D109, D110). */
export function ActivityHeatmap({ days, todayDate, selectedDate, onSelect }: ActivityHeatmapProps) {
  const inputId = useId();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef(new Map<string, HTMLButtonElement>());
  const interactedRef = useRef(false);
  const initialScrollDoneRef = useRef(false);

  const calendar = useMemo(() => buildHeatmapCalendar(days), [days]);
  const dates = useMemo(() => days.map((day) => day.date), [days]);
  const dateSet = useMemo(() => new Set(dates), [dates]);

  const initialFocus =
    selectedDate && dateSet.has(selectedDate)
      ? selectedDate
      : dateSet.has(todayDate)
        ? todayDate
        : (dates.at(-1) ?? "");

  const [focusDate, setFocusDate] = useState(initialFocus);
  const [inputValue, setInputValue] = useState(selectedDate ?? "");
  const [previousSelected, setPreviousSelected] = useState(selectedDate);

  if (selectedDate !== previousSelected) {
    setPreviousSelected(selectedDate);
    if (selectedDate && dateSet.has(selectedDate)) {
      setFocusDate(selectedDate);
      setInputValue(selectedDate);
    }
  }

  const tabStop = dateSet.has(focusDate) ? focusDate : initialFocus;

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || initialScrollDoneRef.current || interactedRef.current || days.length === 0) {
      return;
    }
    scroller.scrollLeft = scroller.scrollWidth;
    initialScrollDoneRef.current = true;
  }, [days.length]);

  const markInteraction = () => {
    interactedRef.current = true;
  };

  function focusDay(date: string) {
    setFocusDate(date);
    const button = buttonRefs.current.get(date);
    button?.focus({ preventScroll: true });
    const scroller = scrollerRef.current;
    if (button && scroller) {
      scrollCellIntoView(scroller, button);
    }
  }

  function onGridKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!NAVIGATION_KEYS.has(event.key)) {
      return;
    }
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }
    const current = target.dataset.date;
    if (!current) {
      return;
    }
    event.preventDefault();
    markInteraction();
    focusDay(nextHeatmapDate(dates, current, event.key as HeatmapNavigationKey));
  }

  const firstDate = dates[0] ?? "";
  const lastDate = dates.at(-1) ?? "";

  function onDateInput(value: string) {
    setInputValue(value);
    markInteraction();
    if (
      value &&
      isCalendarDate(value) &&
      value >= firstDate &&
      value <= lastDate &&
      dateSet.has(value)
    ) {
      onSelect(value);
    }
  }

  return (
    <div className="activity-heatmap-block">
      <div className="activity-heatmap-layout">
        <div className="activity-heatmap-weekdays" aria-hidden="true">
          {WEEKDAYS.map((weekday) => (
            <span key={weekday}>{weekday}</span>
          ))}
        </div>
        <div
          ref={scrollerRef}
          className="activity-heatmap-scroll"
          onScroll={markInteraction}
          onPointerDown={markInteraction}
        >
          <div
            className="activity-heatmap-months"
            aria-hidden="true"
            style={{ gridTemplateColumns: `repeat(${Math.max(calendar.columns, 1)}, var(--heatmap-cell))` }}
          >
            {calendar.monthLabels.map((month) => (
              <span key={`${month.column}-${month.label}`} style={{ gridColumnStart: month.column + 1 }}>
                {month.label}
              </span>
            ))}
          </div>
          <div
            className="activity-heatmap"
            role="group"
            aria-label="Reading activity by day, latest 365 days"
            style={{ gridTemplateColumns: `repeat(${Math.max(calendar.columns, 1)}, var(--heatmap-cell))` }}
            onKeyDown={onGridKeyDown}
          >
            {calendar.cells.map((cell) => {
              if (cell.kind === "padding") {
                return (
                  <span
                    key={cell.key}
                    aria-hidden="true"
                    className="activity-heatmap-cell activity-heatmap-padding"
                  />
                );
              }
              const level = intensity(cell.seconds);
              const selected = selectedDate === cell.date;
              const isToday = cell.date === todayDate;
              return (
                <button
                  key={cell.date}
                  ref={(node) => {
                    if (node) {
                      buttonRefs.current.set(cell.date, node);
                    } else {
                      buttonRefs.current.delete(cell.date);
                    }
                  }}
                  type="button"
                  data-date={cell.date}
                  tabIndex={cell.date === tabStop ? 0 : -1}
                  aria-label={heatmapDayLabel(cell.date, cell.seconds)}
                  aria-pressed={selected}
                  aria-current={isToday ? "date" : undefined}
                  title={heatmapDayLabel(cell.date, cell.seconds)}
                  data-level={level}
                  data-today={isToday || undefined}
                  className={cn("activity-heatmap-cell", selected && "activity-heatmap-cell-selected")}
                  onFocus={() => setFocusDate(cell.date)}
                  onClick={() => {
                    markInteraction();
                    onSelect(cell.date);
                  }}
                />
              );
            })}
          </div>
        </div>
      </div>

      <div className="activity-heatmap-footer">
        <div className="activity-heatmap-legend text-muted-foreground" aria-hidden="true">
          <span>Less</span>
          <span className="activity-heatmap-cell" data-level="0" />
          <span className="activity-heatmap-cell" data-level="1" />
          <span className="activity-heatmap-cell" data-level="2" />
          <span className="activity-heatmap-cell" data-level="3" />
          <span className="activity-heatmap-cell" data-level="4" />
          <span>More</span>
        </div>
        <div className="activity-heatmap-date">
          <label htmlFor={inputId}>Choose a day</label>
          <input
            id={inputId}
            type="date"
            min={firstDate || undefined}
            max={lastDate || undefined}
            value={inputValue}
            onChange={(event) => onDateInput(event.target.value)}
          />
        </div>
      </div>
    </div>
  );
}
