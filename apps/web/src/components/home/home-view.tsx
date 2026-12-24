"use client";

import { useCallback, useEffect } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  ChartNoAxesCombined,
  LibraryBig,
  NotebookPen,
  RefreshCw,
  Upload,
} from "lucide-react";
import {
  ActivityBanner,
  ActivityEmptyState,
  streakLabel,
} from "@/components/home/activity-sections";
import { heatmapDayLabel } from "@/components/home/heatmap-calendar";
import {
  buildWeekDays,
  displayPercent,
  selectContinueReading,
  selectStartReading,
} from "@/components/home/home-reading";
import type { WeekDay } from "@/components/home/home-reading";
import { BookCover } from "@/components/library/book-cover";
import { formatLastRead } from "@/components/library/library-ui";
import "@/components/library/library.css";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api";
import type { Book } from "@/lib/api";
import {
  activitySummaryKey,
  useActivitySummary,
  useInitializeAccountTimezone,
} from "@/lib/activity-queries";
import type { ActivitySummary } from "@/lib/activity-queries";
import { formatReadingMinutes } from "@/lib/format-reading-time";
import { queryKeys, useBooks } from "@/lib/queries";
import { cn } from "@/lib/utils";
import "./home.css";

const FOCUS_RING =
  "focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none";

function errorMessage(error: unknown, fallback: string) {
  return error instanceof ApiError && error.message ? error.message : fallback;
}

function lastReadLabel(iso: string | null | undefined): string | null {
  const text = formatLastRead(iso);
  if (text === "—") {
    return null;
  }
  // "Just now" / "Yesterday" read as a phrase; dates and "5 min ago" stay as-is.
  const phrase = text === "Just now" || text === "Yesterday" ? text.toLowerCase() : text;
  return `Last read ${phrase}`;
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

function SectionHeading({
  id,
  children,
  action,
}: {
  id: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <h2 id={id} className="text-[16px] font-semibold tracking-[-0.015em] text-r5-fg">
        {children}
      </h2>
      {action}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Continue reading                                                    */
/* ------------------------------------------------------------------ */

function ResumeHeroCard({ book }: { book: Book }) {
  const percent = displayPercent(book);
  const lastRead = lastReadLabel(book.progressUpdatedAt);
  return (
    <Link
      href={`/read/${book.id}`}
      aria-label={`Resume ${book.title}`}
      aria-describedby={`resume-meta-${book.id}`}
      data-testid="continue-hero"
      className={cn(
        "library-cover-link home-resume-hero group flex gap-4 rounded-r5-lg border border-r5-border bg-r5-surface p-4 transition-colors duration-150 hover:border-r5-border-strong sm:gap-6 sm:p-5",
        FOCUS_RING,
      )}
    >
      <BookCover book={book} size="grid" className="w-[88px] shrink-0 sm:w-[120px]" />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="text-[12px] font-medium text-r5-fg-muted">
          {book.format === "pdf" ? "PDF" : "EPUB"}
        </p>
        <h3 className="mt-1 font-serif text-[19px] leading-[1.25] font-medium tracking-[-0.01em] text-r5-fg break-words sm:text-[22px]">
          {book.title}
        </h3>
        <p className="mt-1 truncate text-[14px] text-r5-fg-muted">
          {book.author || "Unknown author"}
        </p>
        <div id={`resume-meta-${book.id}`} className="mt-auto grid gap-2 pt-4">
          <div className="flex items-center gap-3">
            <Progress
              size="md"
              tone="accent"
              value={percent}
              aria-hidden="true"
              className="flex-1"
            />
            <span className="shrink-0 text-[13px] font-medium text-r5-fg tabular-nums">
              {percent}%
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
            {lastRead ? (
              <span className="text-[13px] text-r5-fg-muted">{lastRead}</span>
            ) : (
              <span />
            )}
            <span
              aria-hidden="true"
              className="inline-flex h-11 items-center gap-2 rounded-r5-md bg-r5-accent px-3.5 text-[14px] font-medium text-r5-on-accent transition-colors duration-150 group-hover:bg-r5-accent-hover sm:h-9"
            >
              <BookOpen className="size-4" strokeWidth={1.75} />
              Resume
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}

function ResumeCard({ book }: { book: Book }) {
  const percent = displayPercent(book);
  const lastRead = lastReadLabel(book.progressUpdatedAt);
  return (
    <li className="min-w-0">
      <Link
        href={`/read/${book.id}`}
        aria-label={`Resume ${book.title}`}
        aria-describedby={`resume-meta-${book.id}`}
        className={cn(
          "library-cover-link home-resume-card flex h-full gap-3 rounded-r5-md p-2 transition-colors duration-150 hover:bg-r5-muted/60",
          FOCUS_RING,
        )}
      >
        <BookCover book={book} size="preview" className="w-[52px] shrink-0" />
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
          <h3 className="truncate text-[14px] leading-[1.35] font-medium text-r5-fg">
            {book.title}
          </h3>
          <p className="truncate text-[13px] text-r5-fg-muted">
            {book.author || "Unknown author"}
          </p>
          <div id={`resume-meta-${book.id}`} className="mt-1.5 grid gap-1">
            <div className="flex items-center gap-2">
              <Progress
                size="sm"
                tone="accent"
                value={percent}
                aria-hidden="true"
                className="flex-1"
              />
              <span className="shrink-0 text-[12px] text-r5-fg-muted tabular-nums">
                {percent}%
              </span>
            </div>
            {lastRead ? <span className="text-[12px] text-r5-fg-muted">{lastRead}</span> : null}
          </div>
        </div>
      </Link>
    </li>
  );
}

function StartCard({ book }: { book: Book }) {
  return (
    <li className="min-w-0">
      <Link
        href={`/read/${book.id}`}
        aria-label={`Start ${book.title}`}
        className={cn(
          "library-cover-link home-start-card block rounded-r5-sm",
          FOCUS_RING,
        )}
      >
        <BookCover book={book} size="grid" />
        <span className="mt-2 block truncate text-[14px] leading-[1.35] font-medium text-r5-fg">
          {book.title}
        </span>
        <span className="block truncate text-[13px] text-r5-fg-muted">
          {book.author || "Unknown author"}
        </span>
      </Link>
    </li>
  );
}

function ContinueReadingSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading your books" className="grid gap-3">
      <div className="flex gap-4 rounded-r5-lg border border-r5-border p-4 sm:gap-6 sm:p-5">
        <Skeleton className="aspect-[2/3] w-[88px] shrink-0 rounded-r5-sm sm:w-[120px]" />
        <div className="grid flex-1 content-start gap-2.5">
          <Skeleton className="h-3 w-10" />
          <Skeleton className="h-6 w-3/4" />
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="mt-6 h-1.5 w-full rounded-r5-pill" />
          <Skeleton className="h-9 w-28 justify-self-end" />
        </div>
      </div>
      <div className="grid gap-1 sm:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="flex gap-3 p-2">
            <Skeleton className="aspect-[2/3] w-[52px] shrink-0 rounded-r5-sm" />
            <div className="grid flex-1 content-center gap-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3.5 w-1/2" />
              <Skeleton className="h-1 w-full rounded-r5-pill" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ContinueReadingSection() {
  const books = useBooks();

  let body: React.ReactNode;
  let heading = "Continue reading";

  if (books.isPending) {
    body = <ContinueReadingSkeleton />;
  } else if (books.isError) {
    body = (
      <ActivityBanner
        tone="danger"
        role="alert"
        icon={<AlertCircle strokeWidth={1.75} />}
        action={<RetryButton onClick={() => void books.refetch()} />}
      >
        {errorMessage(books.error, "Couldn't load your books.")}
      </ActivityBanner>
    );
  } else if (books.data.length === 0) {
    body = (
      <ActivityEmptyState
        iconTone="accent"
        icon={<BookOpen strokeWidth={1.75} />}
        title="No books yet."
        description="Upload an EPUB or PDF and it will wait for you here."
        className="rounded-r5-lg border border-dashed border-r5-border-strong py-10"
        action={
          <Button variant="primary" size="md" className="min-h-11 sm:min-h-9" asChild>
            <Link href="/library">
              <Upload strokeWidth={1.75} />
              Upload your first book
            </Link>
          </Button>
        }
      />
    );
  } else {
    const resume = selectContinueReading(books.data);
    if (resume.length > 0) {
      const [first, ...rest] = resume;
      body = (
        <div className="grid gap-3">
          <ResumeHeroCard book={first!} />
          {rest.length > 0 ? (
            <ul aria-label="More books in progress" className="grid gap-1 sm:grid-cols-2">
              {rest.map((book) => (
                <ResumeCard key={book.id} book={book} />
              ))}
            </ul>
          ) : null}
        </div>
      );
    } else {
      const start = selectStartReading(books.data);
      if (start.length > 0) {
        heading = "Start reading";
        body = (
          <div className="grid gap-4">
            <p className="text-[14px] text-r5-fg-muted">
              Nothing in progress yet. Pick a book to open.
            </p>
            <ul aria-label="Books to start" className="home-start-grid">
              {start.map((book) => (
                <StartCard key={book.id} book={book} />
              ))}
            </ul>
          </div>
        );
      } else {
        body = (
          <ActivityBanner tone="info" role="status" icon={<BookOpen strokeWidth={1.75} />}>
            Nothing in progress. Every book in your library is finished.{" "}
            <Link
              href="/library"
              className={cn("font-medium text-r5-accent underline underline-offset-4", FOCUS_RING)}
            >
              Open library
            </Link>{" "}
            to add or reopen one.
          </ActivityBanner>
        );
      }
    }
  }

  return (
    <section aria-labelledby="home-continue-heading" className="grid min-w-0 content-start gap-4">
      <SectionHeading
        id="home-continue-heading"
        action={
          books.data && books.data.length > 0 ? (
            <Link
              href="/library"
              className={cn(
                "inline-flex min-h-11 items-center gap-1 rounded-r5-sm text-[13px] font-medium text-r5-fg-muted hover:text-r5-fg sm:min-h-0",
                FOCUS_RING,
              )}
            >
              All books
              <ArrowRight className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          ) : undefined
        }
      >
        {heading}
      </SectionHeading>
      {body}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* This week at a glance                                               */
/* ------------------------------------------------------------------ */

/** Bars scale to the busiest day, but never below 15 min so a short day stays short. */
const WEEK_SCALE_FLOOR_SECONDS = 15 * 60;

function weekDayLabel(day: WeekDay): string {
  const label = heatmapDayLabel(day.date, day.seconds);
  return day.isFuture ? `${label.split(":")[0]}: upcoming` : label;
}

function WeekStrip({ days }: { days: Array<WeekDay> }) {
  const max = Math.max(WEEK_SCALE_FLOOR_SECONDS, ...days.map((day) => day.seconds));
  return (
    <ol aria-label="Reading per day this week" className="home-week-strip">
      {days.map((day) => {
        const height = day.seconds > 0 ? Math.max(8, Math.round((day.seconds / max) * 100)) : 0;
        return (
          <li
            key={day.date}
            className="home-week-day"
            data-today={day.isToday ? "" : undefined}
            data-future={day.isFuture ? "" : undefined}
            aria-current={day.isToday ? "date" : undefined}
          >
            <span className="sr-only">{weekDayLabel(day)}</span>
            <span className="home-week-track" aria-hidden="true">
              {height > 0 ? (
                <span className="home-week-bar" style={{ height: `${height}%` }} />
              ) : null}
            </span>
            <span className="home-week-label" aria-hidden="true">
              {day.isToday ? "Today" : day.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function GlanceStat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="grid min-w-0 content-start gap-0.5">
      <dt className="text-[12px] text-r5-fg-muted sm:text-[13px]">{label}</dt>
      <dd className="text-[18px] leading-[1.2] font-semibold tracking-[-0.015em] text-r5-fg tabular-nums sm:text-[20px]">
        {value}
      </dd>
      {hint ? <dd className="text-[12px] text-r5-fg-muted">{hint}</dd> : null}
    </div>
  );
}

function WeekGlance({ data }: { data: ActivitySummary }) {
  const days = buildWeekDays(data);
  return (
    <div className="grid gap-5">
      <dl className="grid grid-cols-3 gap-x-4">
        <GlanceStat label="Today" value={formatReadingMinutes(data.today.seconds)} />
        <GlanceStat
          label="This week"
          value={formatReadingMinutes(data.week.seconds)}
          hint="Mon–Sun"
        />
        <GlanceStat label="Current streak" value={streakLabel(data.currentStreak)} />
      </dl>
      {days.length === 7 ? <WeekStrip days={days} /> : null}
    </div>
  );
}

function WeekGlanceSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading this week" className="grid gap-5">
      <div className="grid grid-cols-3 gap-x-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="grid gap-1.5">
            <Skeleton className="h-3.5 w-12" />
            <Skeleton className="h-6 w-16" />
          </div>
        ))}
      </div>
      <Skeleton className="h-[76px] w-full rounded-r5-md" />
    </div>
  );
}

function WeekSection({
  summary,
}: {
  summary: ReturnType<typeof useActivitySummary>;
}) {
  return (
    <section
      aria-labelledby="home-week-heading"
      className="grid content-start gap-4 rounded-r5-lg border border-r5-border bg-r5-surface p-4 sm:p-5"
    >
      <SectionHeading id="home-week-heading">This week</SectionHeading>
      {summary.isPending ? (
        <WeekGlanceSkeleton />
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
        <WeekGlance data={summary.data} />
      )}
      <Link
        href="/analytics"
        className={cn(
          "inline-flex min-h-11 items-center gap-1.5 justify-self-start rounded-r5-sm text-[14px] font-medium text-r5-accent hover:underline hover:underline-offset-4 sm:min-h-0",
          FOCUS_RING,
        )}
      >
        See all analytics
        <ArrowRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
      </Link>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export function HomeView() {
  const queryClient = useQueryClient();
  const summary = useActivitySummary();
  const books = useBooks();
  useInitializeAccountTimezone();

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: activitySummaryKey });
    void queryClient.invalidateQueries({ queryKey: queryKeys.books });
  }, [queryClient]);

  useEffect(() => {
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  const noBooks = books.isSuccess && books.data.length === 0;

  return (
    <div className="grid min-w-0 gap-8 sm:gap-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[28px] leading-[1.2] font-semibold tracking-[-0.025em] text-r5-fg">
            Home
          </h1>
          <p className="mt-1.5 max-w-prose text-[14px] leading-relaxed text-r5-fg-muted">
            Pick up where you left off.
          </p>
        </div>
        <div className="hidden shrink-0 items-center gap-2 sm:flex">
          <Button variant="outline" size="md" asChild>
            <Link href="/analytics">
              <ChartNoAxesCombined strokeWidth={1.75} />
              View analytics
            </Link>
          </Button>
          <Button variant={noBooks ? "primary" : "ghost"} size="md" asChild>
            <Link href="/library">
              <LibraryBig strokeWidth={1.75} />
              Open library
            </Link>
          </Button>
        </div>
      </header>

      <div className="grid min-w-0 gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-10">
        <ContinueReadingSection />
        <aside className="grid min-w-0 content-start gap-4" aria-label="Reading summary">
          <WeekSection summary={summary} />
          <p className="flex items-start gap-2 px-1 text-[13px] leading-relaxed text-r5-fg-muted">
            <NotebookPen
              className="mt-0.5 size-4 shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>
              Read a paper copy? Choose Log paper reading from a book&apos;s menu in your{" "}
              <Link
                href="/library"
                className={cn(
                  "font-medium text-r5-fg underline underline-offset-4 hover:text-r5-accent",
                  FOCUS_RING,
                )}
              >
                Library
              </Link>{" "}
              or in the reader.
            </span>
          </p>
        </aside>
      </div>
    </div>
  );
}
