"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ActivityHeatmap } from "@/components/home/activity-heatmap";
import "@/components/home/home.css";
import { ShowcaseCover } from "@/components/showcase/showcase-cover";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, api } from "@/lib/api";
import { formatReadingMinutes } from "@/lib/format-reading-time";
import { cn } from "@/lib/utils";
import "./public-showcase.css";

type PublicBook = {
  id: string;
  title: string;
  author: string | null;
  format: "pdf" | "epub";
  percentComplete: number;
};

type PublicShowcasePayload = {
  profile: { username: string; displayName: string; shareReadingActivity?: boolean };
  books: Array<PublicBook>;
};

type PublicActivityPayload = {
  heatmap: { from?: string; to?: string; days: Array<{ date: string; seconds: number }> };
};

type PublicDayPayload = {
  date: string;
  totalSeconds: number;
  entries: Array<{
    title: string;
    browserSeconds: number;
    paperSeconds: number;
    totalSeconds: number;
  }>;
};

type Filter = "all" | "in-progress" | "finished";

const FILTERS: ReadonlyArray<{ value: Filter; label: string }> = [
  { value: "all", label: "All" },
  { value: "in-progress", label: "In progress" },
  { value: "finished", label: "Finished" },
];

function percentOf(book: PublicBook): number {
  return Math.max(0, Math.min(100, Math.round(book.percentComplete ?? 0)));
}

/** Facts only — counts come straight from the books the owner chose to show. */
function summaryLine(books: Array<PublicBook>): string {
  if (books.length === 0) {
    return "0 books on this shelf";
  }
  const finished = books.filter((book) => percentOf(book) >= 100).length;
  const inProgress = books.filter((book) => {
    const percent = percentOf(book);
    return percent > 0 && percent < 100;
  }).length;
  const parts = [`${books.length} ${books.length === 1 ? "book" : "books"}`];
  if (finished > 0) {
    parts.push(`${finished} finished`);
  }
  if (inProgress > 0) {
    parts.push(`${inProgress} in progress`);
  }
  return parts.join(" · ");
}

function matches(book: PublicBook, filter: Filter): boolean {
  const percent = percentOf(book);
  if (filter === "finished") {
    return percent >= 100;
  }
  if (filter === "in-progress") {
    return percent > 0 && percent < 100;
  }
  return true;
}

export function PublicShowcase({ username }: { username: string }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ["public-showcase", username],
    queryFn: () => api<PublicShowcasePayload>(`/public/showcase/${encodeURIComponent(username)}`),
    retry: false,
    gcTime: 0,
    staleTime: 0,
  });

  const shareActivity = Boolean(query.data?.profile.shareReadingActivity);
  const activity = useQuery({
    queryKey: ["public-showcase-activity", username],
    queryFn: () =>
      api<PublicActivityPayload>(`/public/showcase/${encodeURIComponent(username)}/activity`),
    enabled: shareActivity,
    retry: false,
    gcTime: 0,
    staleTime: 0,
  });

  const defaultActivityDate = (() => {
    const days = activity.data?.heatmap.days;
    if (!days?.length) {
      return null;
    }
    const withTime = [...days].reverse().find((d) => d.seconds > 0);
    return withTime?.date ?? days.at(-1)?.date ?? null;
  })();
  const activeDate = selectedDate ?? defaultActivityDate;

  const dayDetail = useQuery({
    queryKey: ["public-showcase-day", username, activeDate],
    queryFn: () =>
      api<PublicDayPayload>(
        `/public/showcase/${encodeURIComponent(username)}/activity/days/${activeDate}`,
      ),
    enabled: shareActivity && Boolean(activeDate),
    retry: false,
    gcTime: 0,
    staleTime: 0,
  });

  if (query.isPending) {
    return (
      <div aria-busy="true" aria-label="Loading showcase">
        <div className="border-b pb-6">
          <Skeleton className="h-9 w-60" />
          <Skeleton className="mt-2 h-4 w-28" />
          <Skeleton className="mt-4 h-4 w-52" />
        </div>
        <div className="showcase-grid pt-7" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((index) => (
            <div key={index}>
              <Skeleton className="aspect-[2/3] w-full rounded-[5px]" />
              <Skeleton className="mt-2.5 h-4 w-4/5" />
              <Skeleton className="mt-1.5 h-3.5 w-1/2" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (query.isError) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return (
      <section className="showcase-state" role={notFound ? "status" : "alert"}>
        <h1 className="font-serif text-[21px] leading-snug font-medium">
          {notFound ? "Showcase not found" : "Couldn't load showcase"}
        </h1>
        <p className="text-muted-foreground mx-auto mt-2 max-w-[420px] text-[15px]">
          {notFound
            ? "This profile is off, or that username doesn't exist."
            : query.error instanceof Error
              ? query.error.message
              : "Something went wrong while fetching this shelf."}
        </p>
        {notFound ? null : (
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="border-border bg-background hover:border-foreground focus-visible:ring-ring mt-5 min-h-11 rounded-[5px] border px-4 text-[14px] font-medium focus-visible:ring-2 focus-visible:outline-none"
          >
            Try again
          </button>
        )}
      </section>
    );
  }

  const { profile, books } = query.data;
  const shown = books.filter((book) => matches(book, filter));

  return (
    <div>
      <header className="border-b pb-6">
        <h1 className="font-serif text-[26px] leading-[1.22] font-medium tracking-[-0.015em] break-words sm:text-[30px]">
          {profile.displayName}
        </h1>
        <p className="text-muted-foreground mt-1 text-[15px]">@{profile.username}</p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3.5">
          <p className="text-muted-foreground text-[15px] tabular-nums">
            {summaryLine(books)}
          </p>
          {books.length > 0 ? (
            <div
              role="group"
              aria-label="Filter books by reading status"
              className="border-border bg-card inline-flex w-full items-center gap-1 rounded-md border p-0.5 sm:w-auto"
            >
              {FILTERS.map(({ value, label }) => {
                const count = books.filter((book) => matches(book, value)).length;
                const selected = filter === value;
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setFilter(value)}
                    className={cn(
                      "focus-visible:ring-ring flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded px-3 text-[13.5px] tabular-nums transition-colors focus-visible:ring-2 focus-visible:outline-none sm:min-h-9 sm:flex-initial sm:text-[14px]",
                      selected
                        ? "bg-background text-foreground font-medium shadow-[inset_0_0_0_1px_var(--border)]"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {label}
                    <span className="text-muted-foreground font-mono text-[12px]">{count}</span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      </header>

      {books.length === 0 ? (
        <section className="showcase-state" role="status">
          <h2 className="font-serif text-[21px] leading-snug font-medium">
            No books on this showcase yet.
          </h2>
          <p className="text-muted-foreground mx-auto mt-2 max-w-[420px] text-[15px]">
            Books added to @{profile.username}&apos;s library will appear here.
          </p>
        </section>
      ) : shown.length === 0 ? (
        <section className="showcase-state" role="status">
          <h2 className="font-serif text-[21px] leading-snug font-medium">No books in this view</h2>
          <p className="text-muted-foreground mx-auto mt-2 max-w-[420px] text-[15px]">
            Switch back to All to see every book on this shelf.
          </p>
        </section>
      ) : (
        <ul className="showcase-grid pt-7" aria-label="Books on this shelf">
          {shown.map((book) => {
            const percent = percentOf(book);
            const finished = percent >= 100;
            const progressText = finished
              ? "Finished"
              : percent > 0
                ? `${percent}% read`
                : "Not started";
            return (
              <li key={book.id} className="flex min-w-0 flex-col">
                <ShowcaseCover
                  seed={book.id}
                  title={book.title}
                  author={book.author}
                  format={book.format}
                  finished={finished}
                />
                <div className="mt-2.5 flex min-w-0 flex-col gap-1">
                  <h2
                    className="font-serif truncate text-[15px] font-medium"
                    title={book.title}
                  >
                    {book.title}
                  </h2>
                  <p className="text-muted-foreground truncate text-[14px]">
                    {book.author || "Unknown author"}
                  </p>
                  <div className="mt-0.5 flex flex-col gap-1">
                    <div
                      role="meter"
                      aria-label={`Reading progress for ${book.title}`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={percent}
                      className="bg-border h-0.5 w-full overflow-hidden rounded-sm"
                    >
                      <div className="bg-brand-accent h-full" style={{ width: `${percent}%` }} />
                    </div>
                    <span className="text-muted-foreground font-mono text-[12px] tabular-nums">
                      {progressText}
                    </span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {shareActivity ? (
        <section className="mt-10 border-t pt-8" aria-label="Reading activity">
          <h2 className="font-serif text-[21px] font-medium tracking-[-0.015em]">Reading activity</h2>
          <p className="text-muted-foreground mt-1 text-[14px]">
            Dates and minutes only. Private books are grouped without titles.
          </p>
          {activity.isPending ? (
            <Skeleton className="mt-4 h-32 w-full max-w-xl" />
          ) : activity.isError ? (
            <p className="text-muted-foreground mt-4 text-[14px]">Activity isn&apos;t available.</p>
          ) : activity.data ? (
            <div className="mt-4 grid gap-4">
              <ActivityHeatmap
                days={activity.data.heatmap.days}
                todayDate={
                  activity.data.heatmap.to ?? activity.data.heatmap.days.at(-1)?.date ?? ""
                }
                selectedDate={activeDate}
                onSelect={setSelectedDate}
              />
              {activeDate ? (
                <div className="grid max-w-md gap-2">
                  <h3 className="text-[15px] font-medium">{activeDate}</h3>
                  {dayDetail.isPending ? (
                    <div role="status" aria-live="polite">
                      <span className="sr-only">Loading reading for this day</span>
                      <Skeleton className="h-16 w-full" />
                    </div>
                  ) : dayDetail.isError ? (
                    <div className="grid gap-2">
                      <p className="text-muted-foreground text-sm" role="alert">
                        Couldn&apos;t load that day.
                      </p>
                      <button
                        type="button"
                        className="border-border min-h-11 w-fit rounded-md border px-3 text-sm"
                        onClick={() => void dayDetail.refetch()}
                      >
                        Try again
                      </button>
                    </div>
                  ) : dayDetail.data && dayDetail.data.totalSeconds === 0 ? (
                    <p className="text-muted-foreground text-sm">No reading this day.</p>
                  ) : dayDetail.data ? (
                    <ul className="grid gap-2">
                      {dayDetail.data.entries.map((entry) => (
                        <li key={entry.title} className="text-[14px]">
                          <span className="font-medium">{entry.title}</span>
                          <span className="text-muted-foreground">
                            {" "}
                            · {formatReadingMinutes(entry.totalSeconds)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
