/** Monday-first calendar layout for the activity heatmap. Date-only UTC arithmetic. */

export type HeatmapDay = { date: string; seconds: number };

export type HeatmapCell =
  | { kind: "padding"; key: string }
  | { kind: "day"; date: string; seconds: number };

export type HeatmapCalendar = {
  /** Column-major order: seven cells per calendar week. */
  cells: Array<HeatmapCell>;
  columns: number;
  monthLabels: Array<{ column: number; label: string }>;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function utcDate(date: string): Date | null {
  if (!DATE_RE.test(date)) {
    return null;
  }
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  const value = new Date(Date.UTC(2000, 0, 1));
  value.setUTCFullYear(year, month - 1, day);
  if (
    value.getUTCFullYear() !== year ||
    value.getUTCMonth() !== month - 1 ||
    value.getUTCDate() !== day
  ) {
    return null;
  }
  return value;
}

export function isCalendarDate(value: string): boolean {
  return utcDate(value) !== null;
}

/** Monday = 0 … Sunday = 6. */
export function mondayIndex(date: string): number {
  const value = utcDate(date);
  if (!value) {
    return 0;
  }
  return (value.getUTCDay() + 6) % 7;
}

export function formatHeatmapDate(date: string): string {
  const value = utcDate(date);
  if (!value) {
    return date;
  }
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(value);
}

export function formatHeatmapDuration(seconds: number): string {
  const minutes = Math.floor(Math.max(0, seconds) / 60);
  if (minutes < 60) {
    return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const hourText = `${hours} ${hours === 1 ? "hour" : "hours"}`;
  return rest === 0 ? hourText : `${hourText} ${rest} ${rest === 1 ? "minute" : "minutes"}`;
}

export function heatmapDayLabel(date: string, seconds: number): string {
  const label = formatHeatmapDate(date);
  if (seconds <= 0) {
    return `${label}: no reading`;
  }
  if (seconds < 60) {
    return `${label}: less than one minute`;
  }
  return `${label}: ${formatHeatmapDuration(seconds)}`;
}

/** Short display date ("Dec 23, 2026") for Round 5 UI surfaces. */
export function formatDisplayDate(date: string): string {
  const value = utcDate(date);
  if (!value) {
    return date;
  }
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(value);
}

/** Long display date with weekday ("Wednesday, Dec 23, 2026") for day breakdown headings. */
export function formatLongDisplayDate(date: string): string {
  const value = utcDate(date);
  if (!value) {
    return date;
  }
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(value);
}

/** Tooltip text ("Dec 23, 2026: 42 minutes") for heatmap hover/focus tooltips. */
export function formatHeatmapTooltip(date: string, seconds: number): string {
  const label = formatDisplayDate(date);
  if (seconds <= 0) {
    return `${label}: no reading`;
  }
  if (seconds < 60) {
    return `${label}: less than 1 min`;
  }
  return `${label}: ${formatHeatmapDuration(seconds)}`;
}

function monthName(date: string): string {
  const value = utcDate(date);
  if (!value) {
    return "";
  }
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short" }).format(value);
}

export function buildHeatmapCalendar(days: Array<HeatmapDay>): HeatmapCalendar {
  if (days.length === 0) {
    return { cells: [], columns: 0, monthLabels: [] };
  }

  const cells: Array<HeatmapCell> = [];
  const leading = mondayIndex(days[0]!.date);
  for (let i = 0; i < leading; i++) {
    cells.push({ kind: "padding", key: `leading-${i}` });
  }
  for (const day of days) {
    cells.push({ kind: "day", date: day.date, seconds: day.seconds });
  }
  let trailing = 0;
  while (cells.length % 7 !== 0) {
    cells.push({ kind: "padding", key: `trailing-${trailing}` });
    trailing += 1;
  }

  const columns = cells.length / 7;
  const monthLabels: Array<{ column: number; label: string }> = [];
  let previousMonth = "";
  for (let column = 0; column < columns; column++) {
    const firstDay = cells
      .slice(column * 7, column * 7 + 7)
      .find((cell): cell is Extract<HeatmapCell, { kind: "day" }> => cell.kind === "day");
    if (!firstDay) {
      continue;
    }
    const month = firstDay.date.slice(0, 7);
    if (month !== previousMonth) {
      monthLabels.push({ column, label: monthName(firstDay.date) });
      previousMonth = month;
    }
  }

  return { cells, columns, monthLabels };
}

export type HeatmapNavigationKey =
  | "ArrowUp"
  | "ArrowDown"
  | "ArrowLeft"
  | "ArrowRight"
  | "Home"
  | "End";

export function nextHeatmapDate(
  dates: Array<string>,
  current: string,
  key: HeatmapNavigationKey,
): string {
  if (dates.length === 0) {
    return current;
  }
  const index = dates.indexOf(current);
  if (index < 0) {
    return dates.at(-1)!;
  }
  let target = index;
  if (key === "ArrowUp") {
    target = index - 1;
  }
  if (key === "ArrowDown") {
    target = index + 1;
  }
  if (key === "ArrowLeft") {
    target = index - 7;
  }
  if (key === "ArrowRight") {
    target = index + 7;
  }
  if (key === "Home") {
    target = 0;
  }
  if (key === "End") {
    target = dates.length - 1;
  }
  const clamped = Math.min(dates.length - 1, Math.max(0, target));
  return dates.at(clamped)!;
}
