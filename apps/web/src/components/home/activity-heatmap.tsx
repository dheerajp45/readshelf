"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { Calendar } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  buildHeatmapCalendar,
  formatHeatmapTooltip,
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
  variant?: "home" | "analytics";
  heading?: string;
  subheading?: string;
  mobileSubheading?: string;
  empty?: boolean;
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

type TooltipState = {
  text: string;
  x: number;
  y: number;
};

/** Calendar heatmap for the latest ~365 days (D109, D110). */
export function ActivityHeatmap({
  days,
  todayDate,
  selectedDate,
  onSelect,
  variant = "home",
  heading,
  subheading,
  mobileSubheading,
  empty = false,
}: ActivityHeatmapProps) {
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
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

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

  function showTooltip(node: HTMLElement, date: string, seconds: number) {
    const rect = node.getBoundingClientRect();
    const rawX = rect.left + rect.width / 2;
    const clampedX = Math.min(Math.max(rawX, 96), window.innerWidth - 96);
    setTooltip({
      text: formatHeatmapTooltip(date, seconds),
      x: clampedX,
      y: rect.top - 8,
    });
  }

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

  const datePickerControl = (
    <div className="activity-heatmap-date flex flex-col items-start gap-1.5 sm:items-stretch">
      <label
        htmlFor={inputId}
        className="sr-only text-[13px] font-medium text-r5-fg-muted sm:not-sr-only"
      >
        Choose a day
      </label>
      <div className="relative flex h-11 w-full min-w-[140px] items-center justify-center rounded-r5-md border border-r5-border-strong bg-r5-surface px-3.5 text-[14px] font-medium text-r5-fg shadow-r5-control transition-colors duration-150 focus-within:border-r5-accent focus-within:shadow-[0_0_0_3px_var(--color-r5-focus)] sm:h-9 sm:w-[200px] sm:justify-start sm:px-0 sm:font-normal">
        <Calendar
          className="pointer-events-none mr-2 size-4 shrink-0 text-r5-fg-muted sm:absolute sm:left-3 sm:mr-0"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <span className="pointer-events-none whitespace-nowrap sm:hidden" aria-hidden="true">
          Choose a day
        </span>
        <input
          id={inputId}
          type="date"
          min={firstDate || undefined}
          max={lastDate || undefined}
          value={inputValue}
          onChange={(event) => onDateInput(event.target.value)}
          className="absolute inset-0 size-full cursor-pointer rounded-r5-md bg-transparent opacity-0 outline-none sm:static sm:h-full sm:w-full sm:pr-2.5 sm:pl-9 sm:text-[14px] sm:text-r5-fg sm:opacity-100 [color-scheme:light] dark:[color-scheme:dark]"
        />
      </div>
    </div>
  );

  const gridAriaLabel = empty
    ? "No reading in the last 365 days"
    : "Reading activity by day, latest 365 days";

  return (
    <div className="activity-heatmap-block" data-variant={variant}>
      {heading ? (
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="grid gap-1">
            <h2
              className={cn(
                "font-semibold tracking-[-0.015em] text-r5-fg",
                variant === "analytics" ? "text-[14px]" : "text-[16px]",
              )}
            >
              {heading}
            </h2>
            {subheading ? (
              <p className="text-[13px] text-r5-fg-muted">
                {mobileSubheading ? (
                  <>
                    <span className="sm:hidden">{mobileSubheading}</span>
                    <span className="hidden sm:inline">{subheading}</span>
                  </>
                ) : (
                  subheading
                )}
              </p>
            ) : null}
          </div>
          <div className="shrink-0">{datePickerControl}</div>
        </div>
      ) : null}

      <div className="activity-heatmap-layout">
        <div className="activity-heatmap-weekdays" aria-hidden="true">
          {WEEKDAYS.map((weekday) => (
            <span key={weekday}>{weekday}</span>
          ))}
        </div>
        <div
          ref={scrollerRef}
          className="activity-heatmap-scroll"
          onScroll={() => {
            markInteraction();
            setTooltip(null);
          }}
          onPointerDown={markInteraction}
          onPointerLeave={() => setTooltip(null)}
        >
          <div
            className="activity-heatmap-months"
            aria-hidden="true"
            style={{
              gridTemplateColumns: `repeat(${Math.max(calendar.columns, 1)}, var(--heatmap-cell))`,
            }}
          >
            {calendar.monthLabels.map((month) => (
              <span
                key={`${month.column}-${month.label}`}
                style={{ gridColumnStart: month.column + 1 }}
              >
                {month.label}
              </span>
            ))}
          </div>
          <div
            className="activity-heatmap"
            role="group"
            aria-label={gridAriaLabel}
            style={{
              gridTemplateColumns: `repeat(${Math.max(calendar.columns, 1)}, var(--heatmap-cell))`,
            }}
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
                  data-level={level}
                  data-today={isToday || undefined}
                  className={cn("activity-heatmap-cell", selected && "activity-heatmap-cell-selected")}
                  onPointerEnter={(event) => {
                    if (event.pointerType === "mouse") {
                      showTooltip(event.currentTarget, cell.date, cell.seconds);
                    }
                  }}
                  onPointerLeave={() => setTooltip(null)}
                  onFocus={(event) => {
                    setFocusDate(cell.date);
                    if (event.currentTarget.matches(":focus-visible")) {
                      showTooltip(event.currentTarget, cell.date, cell.seconds);
                    }
                  }}
                  onBlur={() => setTooltip(null)}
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
        <div className="activity-heatmap-legend" aria-hidden="true">
          <span className="activity-heatmap-legend-group">
            <span className="mr-0.5">Less</span>
            <span className="activity-heatmap-cell" data-level="0" />
            <span className="activity-heatmap-cell" data-level="1" />
            <span className="activity-heatmap-cell" data-level="2" />
            <span className="activity-heatmap-cell" data-level="3" />
            <span className="activity-heatmap-cell" data-level="4" />
            <span className="ml-0.5">More</span>
          </span>
          <span className="activity-heatmap-legend-group">
            <span className="activity-heatmap-cell" data-level="0" data-today />
            <span>Today</span>
          </span>
          {variant === "home" ? (
            <>
              <span className="activity-heatmap-legend-group hidden sm:inline-flex">
                <span className="activity-heatmap-cell activity-heatmap-cell-selected" data-level="0" />
                <span>Selected</span>
              </span>
              <span className="text-[12px] text-r5-fg-muted sm:hidden">Swipe for earlier</span>
            </>
          ) : (
            <span className="hidden text-[12px] text-r5-fg-muted sm:inline">
              Less than 15 min · 15–45 min · 45 min–2 hr · 2 hr or more
            </span>
          )}
        </div>
        {heading ? null : datePickerControl}
      </div>

      {tooltip ? (
        <div
          aria-hidden="true"
          className="activity-heatmap-tooltip"
          style={{ left: `${tooltip.x}px`, top: `${tooltip.y}px` }}
        >
          {tooltip.text}
        </div>
      ) : null}
    </div>
  );
}
