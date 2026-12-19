"use client";

import { useCallback, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ActivityHeatmap } from "@/components/home/activity-heatmap";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, api } from "@/lib/api";
import { formatReadingMinutes } from "@/lib/format-reading-time";
import "./home.css";

type SummaryPayload = {
  timezone: string;
  today: { date: string; seconds: number };
  week: { startDate: string; endDate: string; seconds: number };
  allTimeSeconds: number;
  currentStreak: number;
  longestStreak: number;
  heatmap: { from: string; to: string; days: Array<{ date: string; seconds: number }> };
  trackingNote: string | null;
};

type DayDetailPayload = {
  date: string;
  totalSeconds: number;
  browserSeconds: number;
  paperSeconds: number;
  books: Array<{
    bookId: string;
    title: string;
    author: string | null;
    browserSeconds: number;
    paperSeconds: number;
    totalSeconds: number;
  }>;
};

const summaryKey = ["activity-summary"] as const;

function dayKey(date: string) {
  return ["activity-day", date] as const;
}

export function HomeView() {
  const queryClient = useQueryClient();
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const summary = useQuery({
    queryKey: summaryKey,
    queryFn: () => api<SummaryPayload>("/activity/summary"),
  });

  const activeDate = selectedDate ?? summary.data?.today.date ?? null;

  // Persist browser timezone once if the account has none yet.
  useEffect(() => {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    void (async () => {
      try {
        const settings = await api<{
          readingTimezone: string | null;
        }>("/activity/settings");
        if (!settings.readingTimezone) {
          await api("/activity/settings", {
            method: "PATCH",
            body: { readingTimezone: detected },
          });
          void queryClient.invalidateQueries({ queryKey: summaryKey });
        }
      } catch {
        // Non-fatal — summary still loads with UTC fallback.
      }
    })();
  }, [queryClient]);

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: summaryKey });
    if (activeDate) {
      void queryClient.invalidateQueries({ queryKey: dayKey(activeDate) });
    }
  }, [queryClient, activeDate]);

  useEffect(() => {
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  const day = useQuery({
    queryKey: dayKey(activeDate ?? ""),
    queryFn: () => api<DayDetailPayload>(`/activity/days/${activeDate}`),
    enabled: Boolean(activeDate),
  });

  if (summary.isPending) {
    return (
      <div aria-busy="true" aria-label="Loading home" className="grid gap-8">
        <Skeleton className="h-9 w-40" />
        <div className="grid gap-3 sm:grid-cols-3">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
        <Skeleton className="h-40 w-full max-w-xl" />
      </div>
    );
  }

  if (summary.isError) {
    const message =
      summary.error instanceof ApiError
        ? summary.error.message
        : "Couldn't load your reading activity.";
    return (
      <div className="grid max-w-md gap-3">
        <h1 className="font-serif text-2xl font-medium tracking-[-0.02em]">Home</h1>
        <p className="text-muted-foreground text-[15px] leading-relaxed">{message}</p>
        <Button type="button" variant="outline" className="w-fit" onClick={() => void summary.refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const data = summary.data;
  const empty = data.allTimeSeconds === 0;

  return (
    <div className="grid gap-10">
      <header className="grid gap-2">
        <h1 className="font-serif text-[28px] leading-tight font-medium tracking-[-0.02em]">Home</h1>
        <p className="text-muted-foreground max-w-prose text-[15px] leading-relaxed">
          Your reading time across devices, in {data.timezone.replaceAll("_", " ")}.
        </p>
        {data.trackingNote ? (
          <p className="text-muted-foreground max-w-prose text-sm leading-relaxed">{data.trackingNote}</p>
        ) : null}
      </header>

      {empty ? (
        <p className="text-muted-foreground max-w-prose text-[15px] leading-relaxed">
          No reading time yet. Open a book from your library, or log paper reading from the reader.
        </p>
      ) : null}

      <section aria-label="Reading totals" className="grid gap-3 sm:grid-cols-3">
        <Stat label="Today" value={formatReadingMinutes(data.today.seconds)} />
        <Stat label="This week" value={formatReadingMinutes(data.week.seconds)} hint="Monday–Sunday" />
        <Stat label="All time" value={formatReadingMinutes(data.allTimeSeconds)} />
      </section>

      <section aria-label="Streaks" className="grid gap-3 sm:grid-cols-2">
        <Stat
          label="Current streak"
          value={
            data.currentStreak === 1 ? "1 day" : `${data.currentStreak} days`
          }
        />
        <Stat
          label="Longest streak"
          value={
            data.longestStreak === 1 ? "1 day" : `${data.longestStreak} days`
          }
        />
      </section>

      <section className="grid gap-4" aria-label="Activity heatmap">
        <div className="grid gap-1">
          <h2 className="text-[15px] font-medium">Last 365 days</h2>
          <p className="text-muted-foreground text-sm">Select a day for a per-book breakdown.</p>
        </div>
        <ActivityHeatmap
          days={data.heatmap.days}
          selectedDate={activeDate}
          onSelect={setSelectedDate}
        />
      </section>

      {activeDate ? (
        <section className="grid max-w-xl gap-3" aria-label={`Reading on ${activeDate}`}>
          <h2 className="text-[15px] font-medium">{formatHumanDate(activeDate)}</h2>
          {day.isPending ? (
            <Skeleton className="h-24 w-full" />
          ) : day.isError ? (
            <div className="grid gap-2">
              <p className="text-muted-foreground text-sm">Couldn&apos;t load that day.</p>
              <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => void day.refetch()}>
                Try again
              </Button>
            </div>
          ) : day.data && day.data.totalSeconds === 0 ? (
            <p className="text-muted-foreground text-sm">No reading logged this day.</p>
          ) : day.data ? (
            <ul className="grid gap-3">
              {day.data.books.map((book) => (
                <li key={book.bookId} className="border-border grid gap-1 border-b pb-3 last:border-0">
                  <p className="text-[15px] font-medium">{book.title}</p>
                  {book.author ? (
                    <p className="text-muted-foreground text-sm">{book.author}</p>
                  ) : null}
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
      ) : null}
    </div>
  );
}

function formatHumanDate(iso: string): string {
  // Parse YYYY-MM-DD as a local date so we don't drift across UTC boundaries.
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
    return iso;
  }
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="border-border grid gap-1 border-b pb-3 sm:border-0 sm:pb-0">
      <p className="text-muted-foreground text-sm">{label}</p>
      <p className="text-xl font-medium tracking-[-0.02em]">{value}</p>
      {hint ? <p className="text-muted-foreground text-xs">{hint}</p> : null}
    </div>
  );
}
