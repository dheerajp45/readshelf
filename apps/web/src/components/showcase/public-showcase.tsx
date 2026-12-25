"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, Check, CircleAlert, RefreshCw } from "lucide-react";
import { ActivityHeatmap } from "@/components/home/activity-heatmap";
import "@/components/home/home.css";
import { ShowcaseCover } from "@/components/showcase/showcase-cover";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, api } from "@/lib/api";
import { useWaitedLong } from "@/hooks/use-waited-long";
import { WakingNotice } from "@/components/app-shell/server-status";
import { formatReadingMinutes } from "@/lib/format-reading-time";
import { SELECTED_CONTROL } from "@/lib/selected-control";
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

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return "?";
  }
  if (parts.length === 1) {
    return parts[0].charAt(0).toUpperCase();
  }
  return `${parts[0].charAt(0)}${parts.at(-1)!.charAt(0)}`.toUpperCase();
}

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

  const slow = useWaitedLong(query.isPending);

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
        {slow ? <WakingNotice className="mb-6" /> : null}
        <div className="flex items-center gap-4">
          <Skeleton className="size-12 rounded-full" />
          <div className="space-y-2">
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-3.5 w-24" />
          </div>
        </div>
        <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-b border-r5-border pb-4">
          <Skeleton className="h-3.5 w-44" />
          <Skeleton className="h-9 w-64 rounded-[9px]" />
        </div>
        <div className="showcase-grid pt-8" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <div key={index}>
              <Skeleton className="aspect-[2/3] w-full rounded-r5-sm" />
              <Skeleton className="mt-2.5 h-3.5 w-4/5" />
              <Skeleton className="mt-1.5 h-3 w-1/2" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (query.isError) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return (
      <section
        className="mx-auto flex max-w-[480px] flex-col items-center py-20 text-center"
        role={notFound ? "status" : "alert"}
      >
        <span
          aria-hidden="true"
          className={cn(
            "mb-4 inline-flex size-12 items-center justify-center rounded-full",
            notFound ? "bg-r5-accent-soft text-r5-accent-ink" : "bg-r5-danger-soft text-r5-danger",
          )}
        >
          {notFound ? (
            <BookOpen className="size-5" strokeWidth={1.75} />
          ) : (
            <CircleAlert className="size-5" strokeWidth={1.75} />
          )}
        </span>
        <h1 className="font-sans text-[16px] leading-snug font-semibold text-r5-fg">
          {notFound ? "Showcase not found" : "Couldn't load showcase"}
        </h1>
        <p className="mt-1.5 text-[14px] leading-[1.55] text-r5-fg-muted">
          {notFound
            ? "This profile is off, or that username doesn't exist."
            : query.error instanceof Error
              ? query.error.message
              : "Something went wrong while fetching this shelf."}
        </p>
        <div className="mt-5">
          {notFound ? (
            <Button variant="primary" size="md" asChild className="min-h-11 sm:min-h-9">
              <Link href="/">Go to Readshelf</Link>
            </Button>
          ) : (
            <Button
              type="button"
              variant="primary"
              size="md"
              className="min-h-11 sm:min-h-9"
              onClick={() => void query.refetch()}
            >
              <RefreshCw strokeWidth={1.75} aria-hidden="true" />
              Try again
            </Button>
          )}
        </div>
      </section>
    );
  }

  const { profile, books } = query.data;
  const shown = books.filter((book) => matches(book, filter));

  return (
    <div>
      <header>
        <div className="flex items-center gap-4">
          <div
            aria-hidden="true"
            className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-r5-accent-soft text-[16px] font-semibold text-r5-accent-ink"
          >
            {getInitials(profile.displayName)}
          </div>
          <div className="min-w-0">
            <h1 className="font-serif text-[26px] leading-[1.2] font-medium tracking-[-0.015em] break-words text-r5-fg sm:text-[28px]">
              {profile.displayName}
            </h1>
            <p className="mt-0.5 text-[14px] text-r5-fg-muted">@{profile.username}</p>
          </div>
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-between gap-3.5 border-b border-r5-border pb-4">
          <p className="text-[14px] text-r5-fg-muted tabular-nums">
            {summaryLine(books)}
          </p>
          {books.length > 0 ? (
            <div
              role="group"
              aria-label="Filter books by reading status"
              className="inline-flex w-full items-center gap-0.5 rounded-[9px] bg-r5-muted p-[3px] sm:w-auto"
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
                      "flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-r5-sm px-3 text-[13px] whitespace-nowrap tabular-nums transition-colors duration-150 sm:min-h-8 sm:flex-initial",
                      "focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none",
                      selected
                        ? cn("font-medium", SELECTED_CONTROL)
                        : "font-normal text-r5-fg-muted hover:text-r5-fg",
                    )}
                  >
                    {label}
                    <span className={cn("font-mono text-[12px]", !selected && "text-r5-fg-muted")}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      </header>

      {books.length === 0 ? (
        <section
          className="mx-auto flex max-w-[480px] flex-col items-center py-16 text-center"
          role="status"
        >
          <span
            aria-hidden="true"
            className="mb-4 inline-flex size-12 items-center justify-center rounded-full bg-r5-muted text-r5-fg-muted"
          >
            <BookOpen className="size-5" strokeWidth={1.75} />
          </span>
          <h2 className="font-sans text-[16px] leading-snug font-semibold text-r5-fg">
            No books on this showcase yet.
          </h2>
          <p className="mt-1.5 text-[14px] text-r5-fg-muted">
            Books that @{profile.username} chooses to share will appear here.
          </p>
        </section>
      ) : shown.length === 0 ? (
        <section
          className="mx-auto flex max-w-[480px] flex-col items-center py-16 text-center"
          role="status"
        >
          <h2 className="font-sans text-[16px] leading-snug font-semibold text-r5-fg">
            No books in this view
          </h2>
          <p className="mt-1.5 text-[14px] text-r5-fg-muted">
            Switch back to All to see every book on this shelf.
          </p>
        </section>
      ) : (
        <ul className="showcase-grid pt-8" aria-label="Books on this shelf">
          {shown.map((book) => {
            const percent = percentOf(book);
            const finished = percent >= 100;
            return (
              <li key={book.id} className="flex min-w-0 flex-col">
                <ShowcaseCover
                  seed={book.id}
                  title={book.title}
                  author={book.author}
                  format={book.format}
                  finished={finished}
                />
                <div className="mt-2.5 flex min-w-0 flex-col gap-0.5">
                  <h2
                    className="truncate font-sans text-[14px] font-medium text-r5-fg"
                    title={book.title}
                  >
                    {book.title}
                  </h2>
                  <p className="truncate text-[13px] text-r5-fg-muted">
                    {book.author || "Unknown author"}
                  </p>
                  <div className="mt-1.5 flex h-5 items-center gap-2">
                    {finished ? (
                      <span className="inline-flex h-5 items-center gap-1 rounded-r5-pill bg-r5-success-soft px-2 text-[12px] leading-none font-medium text-r5-success">
                        <Check className="size-3" strokeWidth={2.25} aria-hidden="true" />
                        Finished
                      </span>
                    ) : percent > 0 ? (
                      <>
                        <div
                          role="meter"
                          aria-label={`Reading progress for ${book.title}`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={percent}
                          className="h-1 flex-1 overflow-hidden rounded-r5-pill bg-r5-muted"
                        >
                          <div
                            className="h-full rounded-r5-pill bg-r5-accent"
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                        <span className="shrink-0 font-mono text-[12px] text-r5-fg-muted tabular-nums">
                          {percent}%
                        </span>
                      </>
                    ) : (
                      <span className="inline-flex h-5 items-center rounded-r5-pill bg-r5-muted px-2 text-[12px] leading-none font-medium text-r5-fg-muted">
                        Not started
                      </span>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {shareActivity ? (
        <section className="mt-14 border-t border-r5-border pt-8" aria-label="Reading activity">
          <h2 className="font-serif text-[20px] leading-[1.3] font-medium text-r5-fg">
            Reading activity
          </h2>
          <p className="mt-1 text-[14px] text-r5-fg-muted">
            Reading time by day. Books that aren&apos;t shared are grouped without titles.
          </p>
          {activity.isPending ? (
            <Skeleton className="mt-5 h-32 w-full max-w-xl" />
          ) : activity.isError ? (
            <div className="mt-5 grid gap-2">
              <p className="text-[14px] text-r5-fg-muted" role="alert">
                Couldn&apos;t load reading activity.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-11 w-fit sm:min-h-8"
                onClick={() => void activity.refetch()}
              >
                <RefreshCw strokeWidth={1.75} aria-hidden="true" />
                Try again
              </Button>
            </div>
          ) : activity.data ? (
            <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_280px]">
              <div className="min-w-0">
                <ActivityHeatmap
                  days={activity.data.heatmap.days}
                  todayDate={
                    activity.data.heatmap.to ?? activity.data.heatmap.days.at(-1)?.date ?? ""
                  }
                  selectedDate={activeDate}
                  onSelect={setSelectedDate}
                />
              </div>
              {activeDate ? (
                <div className="grid content-start gap-3 lg:border-l lg:border-r5-border lg:pl-8">
                  <h3 className="text-[14px] font-semibold text-r5-fg tabular-nums">{activeDate}</h3>
                  {dayDetail.isPending ? (
                    <div role="status" aria-live="polite">
                      <span className="sr-only">Loading reading for this day</span>
                      <Skeleton className="h-14 w-full" />
                    </div>
                  ) : dayDetail.isError ? (
                    <div className="grid gap-2">
                      <p className="text-[13px] text-r5-danger" role="alert">
                        Couldn&apos;t load that day.
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-11 w-fit sm:min-h-8"
                        onClick={() => void dayDetail.refetch()}
                      >
                        <RefreshCw strokeWidth={1.75} aria-hidden="true" />
                        Try again
                      </Button>
                    </div>
                  ) : dayDetail.data && dayDetail.data.totalSeconds === 0 ? (
                    <p className="text-[13px] text-r5-fg-muted">No reading this day.</p>
                  ) : dayDetail.data ? (
                    <ul className="divide-y divide-r5-border">
                      {dayDetail.data.entries.map((entry) => (
                        <li
                          key={entry.title}
                          className="flex items-baseline justify-between gap-4 py-2 text-[14px] first:pt-0"
                        >
                          <span className="min-w-0 truncate font-medium text-r5-fg">
                            {entry.title}
                          </span>
                          <span className="shrink-0 font-mono text-[12px] text-r5-fg-muted tabular-nums">
                            {formatReadingMinutes(entry.totalSeconds)}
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

      <section className="mt-14 flex flex-col gap-4 rounded-r5-lg border border-r5-border bg-r5-surface px-6 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-7">
        <div className="min-w-0">
          <h2 className="text-[16px] font-semibold text-r5-fg">Shared from Readshelf</h2>
          <p className="mt-1 text-[14px] text-r5-fg-muted">
            A private library for your PDFs and EPUBs. Notes and files stay off this page.
          </p>
        </div>
        <Button variant="primary" size="lg" asChild className="w-full shrink-0 sm:w-auto">
          <Link href="/sign-up">Start your shelf</Link>
        </Button>
      </section>
    </div>
  );
}
