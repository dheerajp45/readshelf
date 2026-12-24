"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, BookOpen, Check, Info, RefreshCw } from "lucide-react";
import { ActivityHeatmap } from "@/components/home/activity-heatmap";
import {
  ActivityBadge,
  ActivityBanner,
  ActivityDayBreakdown,
  ActivityEmptyState,
  streakLabel,
} from "@/components/home/activity-sections";
import "@/components/home/home.css";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api";
import {
  activityBooksKey,
  activityDayKey,
  activitySummaryKey,
  useActivityBooks,
  useActivityDay,
  useActivitySummary,
  useInitializeAccountTimezone,
} from "@/lib/activity-queries";
import type { ActivityBook } from "@/lib/activity-queries";
import { formatReadingMinutes } from "@/lib/format-reading-time";

function errorMessage(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

function clampPercent(value: number | null | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round(value)));
}

function savedPlaceInfo(book: ActivityBook): { text: string; unavailable: boolean } {
  if (book.percentComplete === null) {
    return { text: "Progress unavailable", unavailable: true };
  }
  if (book.format === "epub") {
    return {
      text: Math.round(book.percentComplete) <= 0 ? "Not started" : "Saved progress",
      unavailable: false,
    };
  }
  if (!book.pdfProgress) {
    return { text: "Progress unavailable", unavailable: true };
  }
  if (book.pdfProgress.savedPage <= 0) {
    return { text: "Not started", unavailable: false };
  }
  return {
    text: `Page ${book.pdfProgress.savedPage} of ${book.pdfProgress.totalPages}`,
    unavailable: false,
  };
}

function RetryButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="min-h-11 sm:min-h-8"
      onClick={onClick}
    >
      <RefreshCw strokeWidth={1.75} />
      Try again
    </Button>
  );
}

export function AnalyticsView() {
  const queryClient = useQueryClient();
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const summary = useActivitySummary();
  const books = useActivityBooks();
  useInitializeAccountTimezone();

  const activeDate = selectedDate ?? summary.data?.today.date ?? null;
  const day = useActivityDay(activeDate);

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: activitySummaryKey });
    void queryClient.invalidateQueries({ queryKey: activityBooksKey });
    if (activeDate) {
      void queryClient.invalidateQueries({ queryKey: activityDayKey(activeDate) });
    }
  }, [queryClient, activeDate]);

  useEffect(() => {
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  const timezone = summary.data?.timezone;
  const pdfProgress = books.data?.pdfProgress;
  const pdfPercent =
    pdfProgress && pdfProgress.totalPages > 0
      ? clampPercent((pdfProgress.savedPages / pdfProgress.totalPages) * 100)
      : 0;

  return (
    <div
      aria-busy={summary.isPending || books.isPending ? "true" : undefined}
      className="grid min-w-0 gap-9 sm:gap-11"
    >
      <header className="max-w-[680px]">
        <h1 className="text-[28px] leading-[1.2] font-semibold tracking-[-0.025em] text-r5-fg">
          Analytics
        </h1>
        <p className="mt-1.5 text-[14px] leading-[1.55] text-r5-fg-muted">
          {timezone
            ? `Reading days follow your account timezone, ${timezone.replaceAll("_", " ")}.`
            : "Reading days follow your account timezone."}{" "}
          Completed books and saved book progress are private to you.
        </p>
        {summary.data?.trackingNote ? (
          <p className="mt-1 text-[13px] leading-relaxed text-r5-fg-muted">
            {summary.data.trackingNote}
          </p>
        ) : null}
      </header>

      <div className="grid gap-7 border-y border-r5-border py-7 lg:grid-cols-[minmax(0,1fr)_1px_360px] lg:gap-x-12 lg:gap-y-0 lg:pt-7 lg:pb-[30px]">
        <section aria-label="Reading time" className="grid min-w-0 content-start gap-4">
          <h2 className="text-[14px] font-semibold text-r5-fg">Reading time</h2>
          {summary.isPending ? (
            <div aria-busy="true" aria-label="Loading reading time" className="grid gap-7">
              <div className="grid gap-2">
                <Skeleton className="h-3.5 w-16" />
                <Skeleton className="h-10 w-32" />
              </div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="grid gap-2">
                    <Skeleton className="h-3.5 w-16" />
                    <Skeleton className="h-6 w-20" />
                  </div>
                ))}
              </div>
            </div>
          ) : summary.isError ? (
            <ActivityBanner
              tone="danger"
              role="alert"
              icon={<AlertCircle strokeWidth={1.75} />}
              action={<RetryButton onClick={() => void summary.refetch()} />}
            >
              {errorMessage(summary.error, "Couldn't load your reading time.")}
            </ActivityBanner>
          ) : (
            <div className="grid">
              <div className="grid gap-1">
                <p className="text-[13px] text-r5-fg-muted">All time</p>
                <p className="text-[36px] leading-[1.1] font-semibold tracking-[-0.03em] text-r5-fg tabular-nums sm:text-[40px]">
                  {formatReadingMinutes(summary.data.allTimeSeconds)}
                </p>
              </div>
              <div className="mt-7 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4 sm:gap-x-0">
                <div className="grid content-start gap-1 sm:pr-5">
                  <p className="text-[13px] text-r5-fg-muted">Today</p>
                  <p className="text-[20px] leading-[1.2] font-semibold tracking-[-0.015em] text-r5-fg tabular-nums">
                    {formatReadingMinutes(summary.data.today.seconds)}
                  </p>
                </div>
                <div className="grid content-start gap-1 sm:border-l sm:border-r5-border sm:px-5">
                  <p className="text-[13px] text-r5-fg-muted">This week</p>
                  <p className="text-[20px] leading-[1.2] font-semibold tracking-[-0.015em] text-r5-fg tabular-nums">
                    {formatReadingMinutes(summary.data.week.seconds)}
                  </p>
                  <p className="text-[12px] text-r5-fg-muted">Monday–Sunday</p>
                </div>
                <div className="grid content-start gap-1 sm:border-l sm:border-r5-border sm:px-5">
                  <p className="text-[13px] text-r5-fg-muted">Current streak</p>
                  <p className="text-[20px] leading-[1.2] font-semibold tracking-[-0.015em] text-r5-fg tabular-nums">
                    {streakLabel(summary.data.currentStreak)}
                  </p>
                </div>
                <div className="grid content-start gap-1 sm:border-l sm:border-r5-border sm:pl-5">
                  <p className="text-[13px] text-r5-fg-muted">Longest streak</p>
                  <p className="text-[20px] leading-[1.2] font-semibold tracking-[-0.015em] text-r5-fg tabular-nums">
                    {streakLabel(summary.data.longestStreak)}
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>

        <div aria-hidden="true" className="h-px w-full bg-r5-border lg:h-auto lg:w-px lg:self-stretch" />

        <section aria-label="Book progress summary" className="grid min-w-0 content-start gap-4">
          <h2 className="text-[14px] font-semibold text-r5-fg">Books</h2>
          {books.isPending ? (
            <div aria-busy="true" aria-label="Loading book progress" className="grid gap-6">
              <div className="grid gap-2">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-10 w-28" />
              </div>
              <div className="grid gap-2">
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="h-6 w-40" />
                <Skeleton className="h-1.5 w-full rounded-r5-pill" />
              </div>
            </div>
          ) : books.isError ? (
            <ActivityBanner
              tone="danger"
              role="alert"
              icon={<AlertCircle strokeWidth={1.75} />}
              action={<RetryButton onClick={() => void books.refetch()} />}
            >
              {errorMessage(books.error, "Couldn't load your book progress.")}
            </ActivityBanner>
          ) : (
            <div className="grid gap-6">
              <div className="grid gap-1">
                <p className="text-[13px] text-r5-fg-muted">Books complete</p>
                <p className="text-[36px] leading-[1.1] font-semibold tracking-[-0.03em] text-r5-fg tabular-nums sm:text-[40px]">
                  {books.data.completedBookCount}{" "}
                  {books.data.completedBookCount === 1 ? "book" : "books"}
                </p>
              </div>
              <div className="grid gap-1.5">
                <p className="text-[13px] text-r5-fg-muted">Saved PDF progress</p>
                {books.data.pdfProgress.bookCount === 0 ? (
                  <p className="text-[15px] font-medium text-r5-fg-muted">
                    No PDF progress available
                  </p>
                ) : (
                  <>
                    <p className="text-[20px] leading-[1.2] font-semibold tracking-[-0.015em] text-r5-fg tabular-nums">
                      {books.data.pdfProgress.savedPages} of {books.data.pdfProgress.totalPages}{" "}
                      pages
                    </p>
                    <Progress
                      size="md"
                      tone="accent"
                      value={pdfPercent}
                      aria-label="Saved PDF progress"
                      className="mt-1"
                    />
                    <p className="text-[12px] text-r5-fg-muted">
                      Across {books.data.pdfProgress.bookCount}{" "}
                      {books.data.pdfProgress.bookCount === 1 ? "PDF" : "PDFs"}
                    </p>
                  </>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {summary.isPending ? (
        <div aria-busy="true" aria-label="Loading activity calendar" className="grid gap-4">
          <div className="flex items-end justify-between gap-4">
            <div className="grid gap-1.5">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-3.5 w-52" />
            </div>
            <Skeleton className="h-9 w-36 sm:w-[200px]" />
          </div>
          <Skeleton className="h-44 w-full rounded-r5-md" />
        </div>
      ) : summary.data ? (
        <div className="grid min-w-0 gap-7">
          <section className="grid min-w-0" aria-label="Activity heatmap">
            <ActivityHeatmap
              variant="analytics"
              heading="Last 365 days"
              subheading="Select a day for a per-book breakdown."
              mobileSubheading="Tap a day for details."
              empty={summary.data.allTimeSeconds === 0}
              days={summary.data.heatmap.days}
              todayDate={summary.data.today.date}
              selectedDate={activeDate}
              onSelect={setSelectedDate}
            />
          </section>
          {activeDate ? (
            <ActivityDayBreakdown
              variant="analytics"
              date={activeDate}
              todayDate={summary.data.today.date}
              isPending={day.isPending}
              isError={day.isError}
              data={day.data}
              onRetry={() => void day.refetch()}
            />
          ) : null}
        </div>
      ) : null}

      <section aria-labelledby="book-progress-heading" className="grid gap-5">
        <div className="grid gap-1.5">
          <h2 id="book-progress-heading" className="text-[14px] font-semibold text-r5-fg">
            Book progress
          </h2>
          <p className="max-w-[620px] text-[13px] leading-relaxed text-r5-fg-muted">
            Progress reflects your saved place. It does not count every page visited or reread.
            Saving an earlier place or deleting a book can reduce these totals.
          </p>
        </div>

        {books.isPending ? (
          <div aria-busy="true" aria-label="Loading book list" className="grid divide-y divide-r5-border border-y border-r5-border">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-3.5 md:grid-cols-[minmax(0,1fr)_96px_220px_200px_112px] md:gap-6"
              >
                <div className="grid gap-1.5">
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-3.5 w-32" />
                </div>
                <Skeleton className="hidden h-3.5 w-10 md:block" />
                <Skeleton className="h-2 w-24 md:w-full" />
                <Skeleton className="hidden h-3.5 w-28 md:block" />
                <div className="hidden md:block" />
              </div>
            ))}
          </div>
        ) : books.isError ? (
          <ActivityBanner
            tone="danger"
            role="alert"
            icon={<AlertCircle strokeWidth={1.75} />}
            action={<RetryButton onClick={() => void books.refetch()} />}
          >
            {errorMessage(books.error, "Couldn't load your book progress.")}
          </ActivityBanner>
        ) : books.data.books.length === 0 ? (
          <ActivityEmptyState
            iconTone="accent"
            icon={<BookOpen strokeWidth={1.75} />}
            title="No books in your library yet."
            className="py-10"
            action={
              <Button variant="primary" size="md" className="min-h-11 sm:min-h-9" asChild>
                <Link href="/library">
                  <BookOpen strokeWidth={1.75} />
                  Open library
                </Link>
              </Button>
            }
          />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block">
              <div
                aria-hidden="true"
                className="grid grid-cols-[minmax(0,1fr)_96px_220px_200px_112px] items-center gap-x-6 border-b border-r5-border pb-2.5 text-[12px] font-medium text-r5-fg-muted"
              >
                <span>Book</span>
                <span>Format</span>
                <span>Progress</span>
                <span>Saved place</span>
                <span className="sr-only">Status</span>
              </div>
              <ul className="divide-y divide-r5-border border-b border-r5-border">
                {books.data.books.map((book) => {
                  const pct =
                    book.percentComplete !== null ? clampPercent(book.percentComplete) : null;
                  const savedPlace = savedPlaceInfo(book);
                  return (
                    <li
                      key={book.bookId}
                      className="grid grid-cols-[minmax(0,1fr)_96px_220px_200px_112px] items-center gap-x-6 py-[13px]"
                    >
                      <div className="min-w-0 grid gap-0.5">
                        <Link
                          href={`/read/${book.bookId}`}
                          className="truncate text-[14px] font-medium text-r5-fg hover:text-r5-accent hover:underline focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none"
                        >
                          {book.title}
                        </Link>
                        {book.author ? (
                          <p className="truncate text-[13px] text-r5-fg-muted">{book.author}</p>
                        ) : null}
                      </div>
                      <span className="font-mono text-[12px] text-r5-fg-muted">
                        {book.format === "pdf" ? "PDF" : "EPUB"}
                      </span>
                      <div className="flex items-center gap-3">
                        {pct !== null ? (
                          <>
                            <Progress
                              size="sm"
                              tone={book.completed ? "success" : "accent"}
                              value={book.completed ? 100 : pct}
                              aria-label={`Reading progress for ${book.title}`}
                              className="flex-1"
                            />
                            <span className="w-9 shrink-0 text-right font-mono text-[12px] text-r5-fg-muted tabular-nums">
                              {pct}%
                            </span>
                          </>
                        ) : (
                          <span className="font-mono text-[12px] text-r5-fg-subtle">—</span>
                        )}
                      </div>
                      <span className="inline-flex min-w-0 items-center gap-1.5 text-[13px] text-r5-fg-muted">
                        {savedPlace.unavailable ? (
                          <Info className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        ) : null}
                        <span className="truncate">{savedPlace.text}</span>
                      </span>
                      <div className="flex justify-end">
                        {book.completed ? (
                          <ActivityBadge tone="success" icon={<Check strokeWidth={2} />}>
                            Complete
                          </ActivityBadge>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Mobile stacked list */}
            <ul className="divide-y divide-r5-border border-y border-r5-border md:hidden">
              {books.data.books.map((book) => {
                const pct =
                  book.percentComplete !== null ? clampPercent(book.percentComplete) : null;
                const savedPlace = savedPlaceInfo(book);
                return (
                  <li key={book.bookId} className="grid gap-2 py-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 grid gap-0.5">
                        <Link
                          href={`/read/${book.bookId}`}
                          className="text-[15px] leading-snug font-medium text-r5-fg break-words hover:text-r5-accent hover:underline focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none"
                        >
                          {book.title}
                        </Link>
                        {book.author ? (
                          <p className="text-[13px] text-r5-fg-muted break-words">{book.author}</p>
                        ) : null}
                      </div>
                      {book.completed ? (
                        <ActivityBadge tone="success" icon={<Check strokeWidth={2} />}>
                          Complete
                        </ActivityBadge>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      <span className="font-mono text-[12px] text-r5-fg-muted">
                        {book.format === "pdf" ? "PDF" : "EPUB"}
                      </span>
                      {pct !== null ? (
                        <div className="flex min-w-[110px] flex-1 items-center gap-2">
                          <Progress
                            size="sm"
                            tone={book.completed ? "success" : "accent"}
                            value={book.completed ? 100 : pct}
                            aria-label={`Reading progress for ${book.title}`}
                            className="flex-1"
                          />
                          <span className="font-mono text-[12px] text-r5-fg-muted tabular-nums">
                            {pct}%
                          </span>
                        </div>
                      ) : null}
                      <span className="inline-flex items-center gap-1 text-[12px] text-r5-fg-muted">
                        {savedPlace.unavailable ? (
                          <Info className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        ) : null}
                        <span>{savedPlace.text}</span>
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
