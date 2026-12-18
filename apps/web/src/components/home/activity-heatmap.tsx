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
  return (
    <div className="activity-heatmap" role="list" aria-label="Reading activity by day">
      {days.map((day) => {
        const level = intensity(day.seconds);
        const selected = selectedDate === day.date;
        return (
          <button
            key={day.date}
            type="button"
            role="listitem"
            aria-label={`${day.date}: ${Math.floor(day.seconds / 60)} minutes`}
            aria-pressed={selected}
            data-level={level}
            className={cn("activity-heatmap-cell", selected && "activity-heatmap-cell-selected")}
            onClick={() => onSelect(day.date)}
          />
        );
      })}
    </div>
  );
}
