"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { ActivityHeatmap } from "@/components/home/activity-heatmap";
import {
  ActivityDayBreakdown,
  ReadingStreaks,
  ReadingTotals,
} from "@/components/home/activity-sections";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api";
import {
  activityDayKey,
  activitySummaryKey,
  useActivityDay,
  useActivitySummary,
  useInitializeAccountTimezone,
} from "@/lib/activity-queries";
import "./home.css";

export function HomeView() {
  const queryClient = useQueryClient();
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const summary = useActivitySummary();
  useInitializeAccountTimezone();

  const activeDate = selectedDate ?? summary.data?.today.date ?? null;

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: activitySummaryKey });
    if (activeDate) {
      void queryClient.invalidateQueries({ queryKey: activityDayKey(activeDate) });
    }
  }, [queryClient, activeDate]);

  useEffect(() => {
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  const day = useActivityDay(activeDate);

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
        <Button type="button" variant="outline" className="min-h-11 w-fit" onClick={() => void summary.refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const data = summary.data;
  const empty = data.allTimeSeconds === 0;

  return (
    <div className="grid min-w-0 gap-10">
      <header className="grid gap-2">
        <h1 className="font-serif text-[28px] leading-tight font-medium tracking-[-0.02em]">Home</h1>
        <p className="text-muted-foreground max-w-prose text-[15px] leading-relaxed">
          Your reading time across devices, in {data.timezone.replaceAll("_", " ")}.
        </p>
        {data.trackingNote ? (
          <p className="text-muted-foreground max-w-prose text-sm leading-relaxed">{data.trackingNote}</p>
        ) : null}
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          <Link
            href="/analytics"
            className="focus-visible:ring-ring inline-flex min-h-11 items-center text-[15px] underline underline-offset-4 focus-visible:ring-2 focus-visible:outline-none"
          >
            View analytics
          </Link>
          <Link
            href="/library"
            className="focus-visible:ring-ring inline-flex min-h-11 items-center text-[15px] underline underline-offset-4 focus-visible:ring-2 focus-visible:outline-none"
          >
            Open library
          </Link>
        </div>
      </header>

      {empty ? (
        <p className="text-muted-foreground max-w-prose text-[15px] leading-relaxed">
          No reading time yet.{" "}
          <Link href="/library" className="text-foreground underline underline-offset-4">
            Open library
          </Link>{" "}
          to start a book, or log paper reading from the reader.
        </p>
      ) : null}

      <ReadingTotals data={data} />
      <ReadingStreaks data={data} />

      <section className="grid min-w-0 gap-4" aria-label="Activity heatmap">
        <div className="grid gap-1">
          <h2 className="text-[15px] font-medium">Last 365 days</h2>
          <p className="text-muted-foreground text-sm">Select a day for a per-book breakdown.</p>
        </div>
        <ActivityHeatmap
          days={data.heatmap.days}
          todayDate={data.today.date}
          selectedDate={activeDate}
          onSelect={setSelectedDate}
        />
      </section>

      {activeDate ? (
        <ActivityDayBreakdown
          date={activeDate}
          isPending={day.isPending}
          isError={day.isError}
          data={day.data}
          onRetry={() => void day.refetch()}
        />
      ) : null}
    </div>
  );
}
