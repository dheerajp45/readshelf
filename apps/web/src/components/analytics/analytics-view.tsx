"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { ActivityHeatmap } from "@/components/home/activity-heatmap";
import {
  ActivityDayBreakdown,
  ReadingStreaks,
  ReadingTotals,
  Stat,
} from "@/components/home/activity-sections";
import "@/components/home/home.css";
import { Button } from "@/components/ui/button";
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

function errorMessage(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

function bookProgressText(book: ActivityBook): string {
  if (book.percentComplete === null) {
    return "Progress unavailable";
  }
  if (book.format === "epub") {
    return `${Math.round(book.percentComplete)}% saved progress`;
  }
  if (!book.pdfProgress) {
    return "Progress unavailable";
  }
  if (book.pdfProgress.savedPage <= 0) {
    return "Not started";
  }
  return `Page ${book.pdfProgress.savedPage} of ${book.pdfProgress.totalPages}`;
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

  return (
    <div className="grid min-w-0 gap-10">
      <header className="grid gap-2">
        <h1 className="font-serif text-[28px] leading-tight font-medium tracking-[-0.02em]">Analytics</h1>
        <p className="text-muted-foreground max-w-prose text-[15px] leading-relaxed">
          {timezone
            ? `Reading days follow your account timezone, ${timezone.replaceAll("_", " ")}.`
            : "Reading days follow your account timezone."}{" "}
          Completed books and saved book progress are private to you.
        </p>
      </header>

      <section aria-label="Reading time" className="grid gap-6">
        <h2 className="text-[15px] font-medium">Reading time</h2>
        {summary.isPending ? (
          <div aria-busy="true" aria-label="Loading reading time" className="grid gap-3 sm:grid-cols-3">
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
          </div>
        ) : summary.isError ? (
          <div className="grid gap-2">
            <p className="text-muted-foreground text-sm" role="alert">
              {errorMessage(summary.error, "Couldn't load your reading time.")}
            </p>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 w-fit"
              onClick={() => void summary.refetch()}
            >
              Try again
            </Button>
          </div>
        ) : (
          <>
            <ReadingTotals data={summary.data} />
            <ReadingStreaks data={summary.data} />
          </>
        )}
      </section>

      <section aria-label="Book progress summary" className="grid gap-4">
        {books.isPending ? (
          <div aria-busy="true" aria-label="Loading book progress" className="grid gap-3 sm:grid-cols-2">
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
          </div>
        ) : books.isError ? (
          <div className="grid gap-2">
            <p className="text-muted-foreground text-sm" role="alert">
              {errorMessage(books.error, "Couldn't load your book progress.")}
            </p>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 w-fit"
              onClick={() => void books.refetch()}
            >
              Try again
            </Button>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <Stat
              label="Books complete"
              value={`${books.data.completedBookCount} ${books.data.completedBookCount === 1 ? "book" : "books"}`}
            />
            <Stat
              label="Saved PDF progress"
              value={
                books.data.pdfProgress.bookCount === 0
                  ? "No PDF progress available"
                  : `${books.data.pdfProgress.savedPages} of ${books.data.pdfProgress.totalPages} pages`
              }
              hint={
                books.data.pdfProgress.bookCount > 0
                  ? `Across ${books.data.pdfProgress.bookCount} ${books.data.pdfProgress.bookCount === 1 ? "PDF" : "PDFs"}`
                  : undefined
              }
            />
          </div>
        )}
      </section>

      {summary.data ? (
        <>
          <section className="grid min-w-0 gap-4" aria-label="Activity heatmap">
            <div className="grid gap-1">
              <h2 className="text-[15px] font-medium">Last 365 days</h2>
              <p className="text-muted-foreground text-sm">Select a day for a per-book breakdown.</p>
            </div>
            <ActivityHeatmap
              days={summary.data.heatmap.days}
              todayDate={summary.data.today.date}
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
        </>
      ) : null}

      <section aria-labelledby="book-progress-heading" className="grid gap-4">
        <div className="grid gap-1">
          <h2 id="book-progress-heading" className="text-[15px] font-medium">
            Book progress
          </h2>
          <p className="text-muted-foreground max-w-prose text-sm leading-relaxed">
            Progress reflects your saved place. It does not count every page visited or reread. Saving an
            earlier place or deleting a book can reduce these totals.
          </p>
        </div>
        {books.isPending ? (
          <Skeleton className="h-24 w-full" aria-label="Loading book list" />
        ) : books.isError ? null : books.data.books.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            No books in your library yet.{" "}
            <Link href="/library" className="text-foreground underline underline-offset-4">
              Open library
            </Link>
          </p>
        ) : (
          <ul className="grid">
            {books.data.books.map((book) => (
              <li
                key={book.bookId}
                className="border-border flex flex-col gap-2 border-b py-4 first:border-t sm:flex-row sm:items-center sm:justify-between sm:gap-6"
              >
                <div className="min-w-0">
                  <Link
                    href={`/read/${book.bookId}`}
                    className="focus-visible:ring-ring font-serif text-base font-medium break-words hover:underline focus-visible:ring-2 focus-visible:outline-none"
                  >
                    {book.title}
                  </Link>
                  {book.author ? <p className="text-muted-foreground text-sm">{book.author}</p> : null}
                </div>
                <div className="text-muted-foreground flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span>{book.format === "pdf" ? "PDF" : "EPUB"}</span>
                  {book.percentComplete !== null ? <span>{Math.round(book.percentComplete)}%</span> : null}
                  <span>{bookProgressText(book)}</span>
                  {book.completed ? <span className="text-foreground font-medium">Complete</span> : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
