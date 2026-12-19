"use client";

import { cn } from "@/lib/utils";

export type HeatmapDay = { date: string; seconds: number };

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

function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Calendar heatmap for the latest ~365 days (D109). */
export function ActivityHeatmap({
  days,
  selectedDate,
  onSelect,
}: {
  days: Array<HeatmapDay>;
  selectedDate: string | null;
  onSelect: (date: string) => void;
}) {
  const today = todayIso();
  return (
    <div className="grid gap-2">
      <div
        className="activity-heatmap"
        role="group"
        aria-label="Reading activity by day, latest 365 days"
      >
        {days.map((day) => {
          const level = intensity(day.seconds);
          const selected = selectedDate === day.date;
          const isToday = day.date === today;
          const minutes = Math.floor(day.seconds / 60);
          return (
            <button
              key={day.date}
              type="button"
              aria-label={
                minutes > 0
                  ? `${day.date}: ${minutes} minute${minutes === 1 ? "" : "s"}`
                  : `${day.date}: no reading`
              }
              aria-pressed={selected}
              aria-current={isToday ? "date" : undefined}
              data-level={level}
              data-today={isToday || undefined}
              className={cn("activity-heatmap-cell", selected && "activity-heatmap-cell-selected")}
              onClick={() => onSelect(day.date)}
            />
          );
        })}
      </div>
      <div
        className="activity-heatmap-legend text-muted-foreground"
        aria-hidden="true"
      >
        <span>Less</span>
        <span className="activity-heatmap-cell" data-level="0" />
        <span className="activity-heatmap-cell" data-level="1" />
        <span className="activity-heatmap-cell" data-level="2" />
        <span className="activity-heatmap-cell" data-level="3" />
        <span className="activity-heatmap-cell" data-level="4" />
        <span>More</span>
      </div>
    </div>
  );
}
