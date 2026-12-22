"use client";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { ActivityDayDetail, ActivitySummary } from "@/lib/activity-queries";
import { formatReadingMinutes } from "@/lib/format-reading-time";
import { formatHeatmapDate } from "./heatmap-calendar";

export function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="border-border grid gap-1 border-b pb-3 sm:border-0 sm:pb-0">
      <p className="text-muted-foreground text-sm">{label}</p>
      <p className="text-xl font-medium tracking-[-0.02em]">{value}</p>
      {hint ? <p className="text-muted-foreground text-xs">{hint}</p> : null}
    </div>
  );
}

export function ReadingTotals({ data }: { data: ActivitySummary }) {
  return (
    <section aria-label="Reading totals" className="grid gap-3 sm:grid-cols-3">
      <Stat label="Today" value={formatReadingMinutes(data.today.seconds)} />
      <Stat label="This week" value={formatReadingMinutes(data.week.seconds)} hint="Monday–Sunday" />
      <Stat label="All time" value={formatReadingMinutes(data.allTimeSeconds)} />
    </section>
  );
}

function streakLabel(days: number) {
  return days === 1 ? "1 day" : `${days} days`;
}

export function ReadingStreaks({ data }: { data: ActivitySummary }) {
  return (
    <section aria-label="Streaks" className="grid gap-3 sm:grid-cols-2">
      <Stat label="Current streak" value={streakLabel(data.currentStreak)} />
      <Stat label="Longest streak" value={streakLabel(data.longestStreak)} />
    </section>
  );
}

export function formatHumanDate(iso: string): string {
  const [y, m, d] = iso.split("-").map((part) => Number.parseInt(part, 10));
  if (!y || !m || !d) {
    return iso;
  }
  const date = new Date(y, m - 1, d);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  try {
    return new Intl.DateTimeFormat(undefined, {
      weekday: "long",
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(date);
  } catch {
    return formatHeatmapDate(iso);
  }
}

export function ActivityDayBreakdown({
  date,
  isPending,
  isError,
  data,
  onRetry,
}: {
  date: string;
  isPending: boolean;
  isError: boolean;
  data: ActivityDayDetail | undefined;
  onRetry: () => void;
}) {
  return (
    <section className="grid max-w-xl gap-3" aria-label={`Reading on ${date}`}>
      <h2 className="text-[15px] font-medium">{formatHumanDate(date)}</h2>
      {isPending ? (
        <div role="status" aria-live="polite" className="grid gap-2">
          <span className="sr-only">Loading reading for this day</span>
          <Skeleton className="h-24 w-full" />
        </div>
      ) : isError ? (
        <div className="grid gap-2">
          <p className="text-muted-foreground text-sm" role="alert">
            Couldn&apos;t load that day.
          </p>
          <Button type="button" variant="outline" size="sm" className="min-h-11 w-fit" onClick={onRetry}>
            Try again
          </Button>
        </div>
      ) : data && data.totalSeconds === 0 ? (
        <p className="text-muted-foreground text-sm">No reading logged this day.</p>
      ) : data ? (
        <ul className="grid gap-3">
          {data.books.map((book) => (
            <li key={book.bookId} className="border-border grid gap-1 border-b pb-3 last:border-0">
              <p className="text-[15px] font-medium">{book.title}</p>
              {book.author ? <p className="text-muted-foreground text-sm">{book.author}</p> : null}
              <p className="text-muted-foreground text-sm">
                {formatReadingMinutes(book.totalSeconds)}
                {book.browserSeconds > 0 && book.paperSeconds > 0
                  ? ` · ${formatReadingMinutes(book.browserSeconds)} in browser · ${formatReadingMinutes(book.paperSeconds)} on paper`
                  : book.paperSeconds > 0
                    ? " · paper"
                    : " · browser"}
              </p>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
