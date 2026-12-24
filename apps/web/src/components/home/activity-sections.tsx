"use client";

import { AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { ActivityDayDetail } from "@/lib/activity-queries";
import { formatReadingMinutes } from "@/lib/format-reading-time";
import { cn } from "@/lib/utils";
import { formatLongDisplayDate } from "./heatmap-calendar";

export function streakLabel(days: number) {
  return days === 1 ? "1 day" : `${days} days`;
}

export function formatDayMinutes(seconds: number): string {
  if (seconds > 0 && seconds < 60) {
    return "Less than 1 min";
  }
  return formatReadingMinutes(seconds);
}

const BANNER_TONES = {
  info: "border-r5-border bg-r5-muted text-r5-fg [&_svg]:text-r5-fg-muted",
  warning: "border-r5-warning/25 bg-r5-warning-soft text-r5-warning [&_svg]:text-r5-warning",
  danger: "border-r5-danger/25 bg-r5-danger-soft text-r5-danger [&_svg]:text-r5-danger",
} as const;

export function ActivityBanner({
  tone = "info",
  icon,
  children,
  action,
  role,
  className,
}: {
  tone?: keyof typeof BANNER_TONES;
  icon?: React.ReactNode;
  children: React.ReactNode;
  action?: React.ReactNode;
  role?: "status" | "alert";
  className?: string;
}) {
  return (
    <div
      role={role}
      className={cn(
        "flex flex-col gap-3 rounded-r5-md border px-3.5 py-2.5 text-[14px] leading-snug sm:flex-row sm:items-center sm:justify-between",
        BANNER_TONES[tone],
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
        {icon ? (
          <span className="mt-0.5 shrink-0 sm:mt-0 [&_svg]:size-4" aria-hidden="true">
            {icon}
          </span>
        ) : null}
        <div className="min-w-0 flex-1">{children}</div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

const BADGE_TONES = {
  neutral: "bg-r5-muted text-r5-fg-muted",
  accent: "bg-r5-accent-soft text-r5-accent-ink",
  success: "bg-r5-success-soft text-r5-success",
} as const;

export function ActivityBadge({
  tone = "neutral",
  icon,
  children,
  className,
}: {
  tone?: keyof typeof BADGE_TONES;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-1 rounded-r5-pill px-2 text-[12px] leading-none font-medium whitespace-nowrap",
        BADGE_TONES[tone],
        className,
      )}
    >
      {icon ? (
        <span className="shrink-0 [&_svg]:size-3" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      {children}
    </span>
  );
}

export function ActivityEmptyState({
  icon,
  iconTone = "muted",
  title,
  description,
  action,
  role,
  className,
}: {
  icon: React.ReactNode;
  iconTone?: "muted" | "accent" | "danger";
  title: string;
  description?: string;
  action?: React.ReactNode;
  role?: "status" | "alert";
  className?: string;
}) {
  const circleClass =
    iconTone === "danger"
      ? "bg-r5-danger-soft text-r5-danger"
      : iconTone === "accent"
        ? "bg-r5-accent-soft text-r5-accent-ink"
        : "bg-r5-muted text-r5-fg-muted";

  return (
    <div
      role={role}
      className={cn(
        "mx-auto flex max-w-[420px] flex-col items-center px-4 text-center",
        className,
      )}
    >
      <div
        className={cn(
          "mb-4 flex size-12 items-center justify-center rounded-full [&_svg]:size-5",
          circleClass,
        )}
        aria-hidden="true"
      >
        {icon}
      </div>
      <h2 className="text-[16px] leading-snug font-semibold text-r5-fg">{title}</h2>
      {description ? (
        <p className="mt-1.5 text-[14px] leading-relaxed text-r5-fg-muted">{description}</p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function formatHumanDate(iso: string): string {
  return formatLongDisplayDate(iso);
}

function readingSourceLine(browserSeconds: number, paperSeconds: number): string {
  if (browserSeconds > 0 && paperSeconds > 0) {
    return `${formatDayMinutes(browserSeconds)} in browser · ${formatDayMinutes(paperSeconds)} on paper`;
  }
  if (paperSeconds > 0) {
    return "On paper";
  }
  return "In browser";
}

export function ActivityDayBreakdown({
  date,
  todayDate,
  isPending,
  isError,
  data,
  onRetry,
  variant = "home",
}: {
  date: string;
  todayDate?: string | null;
  isPending: boolean;
  isError: boolean;
  data: ActivityDayDetail | undefined;
  onRetry: () => void;
  variant?: "home" | "analytics";
}) {
  const isToday = Boolean(todayDate && date === todayDate);
  const HeadingTag = variant === "analytics" ? "h3" : "h2";

  return (
    <section className="grid max-w-[640px]" aria-label={`Reading on ${date}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-r5-border pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <HeadingTag
            className={cn(
              "font-semibold tracking-[-0.015em] text-r5-fg",
              variant === "analytics" ? "text-[14px]" : "text-[16px]",
            )}
          >
            {formatHumanDate(date)}
          </HeadingTag>
          {variant === "home" && isToday ? <ActivityBadge tone="accent">Today</ActivityBadge> : null}
        </div>
        {!isPending && !isError && data && data.totalSeconds > 0 ? (
          <p className="text-[14px] font-semibold text-r5-fg tabular-nums">
            {formatDayMinutes(data.totalSeconds)}
          </p>
        ) : null}
      </div>

      {isPending ? (
        <div role="status" aria-live="polite" className="grid gap-3 py-4">
          <span className="sr-only">Loading reading for this day</span>
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : isError ? (
        <div className="pt-3">
          <ActivityBanner
            tone="danger"
            role="alert"
            icon={<AlertCircle strokeWidth={1.75} />}
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-11 sm:min-h-8"
                onClick={onRetry}
              >
                <RefreshCw strokeWidth={1.75} />
                Try again
              </Button>
            }
          >
            Couldn&apos;t load that day.
          </ActivityBanner>
        </div>
      ) : data && data.totalSeconds === 0 ? (
        <p className="border-b border-r5-border py-4 text-[14px] text-r5-fg-muted">
          No reading logged this day.
        </p>
      ) : data ? (
        <ul className="divide-y divide-r5-border border-b border-r5-border">
          {data.books.map((book) => (
            <li
              key={book.bookId}
              className="flex items-start justify-between gap-4 py-3.5"
            >
              <div className="min-w-0 grid gap-0.5">
                <p className="text-[15px] font-medium text-r5-fg break-words sm:text-[14px]">
                  {book.title}
                </p>
                {book.author ? (
                  <p className="text-[13px] text-r5-fg-muted break-words">{book.author}</p>
                ) : null}
              </div>
              <div className="shrink-0 grid justify-items-end gap-0.5 text-right">
                <p className="text-[14px] font-medium text-r5-fg tabular-nums">
                  {formatDayMinutes(book.totalSeconds)}
                </p>
                <p className="text-[12px] text-r5-fg-muted">
                  {readingSourceLine(book.browserSeconds, book.paperSeconds)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
