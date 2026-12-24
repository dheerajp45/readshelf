"use client";

import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

const MOBILE_QUERY = "(max-width: 767px)";

function subscribeMobile(callback: () => void) {
  const mq = window.matchMedia(MOBILE_QUERY);
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getMobileSnapshot() {
  return window.matchMedia(MOBILE_QUERY).matches;
}

/** True below 768px so menus and dialogs switch to bottom sheets on phones. */
export function useIsMobile(): boolean {
  return useSyncExternalStore(subscribeMobile, getMobileSnapshot, () => false);
}

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnlineSnapshot() {
  return navigator.onLine;
}

/** SSR-safe browser connectivity flag (D056). */
export function useIsOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, getOnlineSnapshot, () => true);
}

const BANNER_TONES = {
  info: "border-r5-border bg-r5-muted text-r5-fg [&_svg]:text-r5-fg-muted",
  accent: "border-r5-accent/25 bg-r5-accent-soft text-r5-accent-ink [&_svg]:text-r5-accent-ink",
  warning: "border-r5-warning/25 bg-r5-warning-soft text-r5-warning [&_svg]:text-r5-warning",
  danger: "border-r5-danger/25 bg-r5-danger-soft text-r5-danger [&_svg]:text-r5-danger",
} as const;

export function R5Banner({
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
  warning: "bg-r5-warning-soft text-r5-warning",
  danger: "bg-r5-danger-soft text-r5-danger",
} as const;

export function R5Badge({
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

const shortDateFormatter = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const fullDateFormatter = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});

/** Quiet relative/short timestamp for "Last read" labels. */
export function formatLastRead(iso: string | null | undefined): string {
  if (!iso) {
    return "—";
  }
  const time = Date.parse(iso);
  if (Number.isNaN(time)) {
    return "—";
  }
  const now = new Date();
  const date = new Date(time);
  const diffMs = now.getTime() - time;
  const diffMinutes = Math.floor(diffMs / 60_000);

  if (diffMs >= 0 && diffMinutes < 1) {
    return "Just now";
  }
  if (diffMs >= 0 && diffMinutes < 60) {
    return diffMinutes === 1 ? "1 min ago" : `${diffMinutes} min ago`;
  }
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffMs >= 0 && diffHours < 24 && now.toDateString() === date.toDateString()) {
    return diffHours === 1 ? "1 hour ago" : `${diffHours} hours ago`;
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (yesterday.toDateString() === date.toDateString()) {
    return "Yesterday";
  }
  return now.getFullYear() === date.getFullYear()
    ? shortDateFormatter.format(date)
    : fullDateFormatter.format(date);
}

/** Short completion date for finished book rows ("Nov 21"). */
export function formatShortDate(iso: string | null | undefined): string | null {
  if (!iso) {
    return null;
  }
  const time = Date.parse(iso);
  if (Number.isNaN(time)) {
    return null;
  }
  return shortDateFormatter.format(new Date(time));
}
