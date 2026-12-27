"use client";

import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { reviewTodayKey } from "@/lib/highlight-queries";

export const activitySummaryKey = ["activity-summary"] as const;
export const activityBooksKey = ["activity-books"] as const;
export const activitySettingsKey = ["activity-settings"] as const;
export const activityDayKeyPrefix = ["activity-day"] as const;
export const readingGoalKey = ["reading-goal"] as const;

export const activityDayKey = (date: string) => ["activity-day", date] as const;

/** Totals move slowly and are costly to work out. Saving progress or a log refreshes them at once. */
const ACTIVITY_STALE_MS = 30_000;

export type ActivitySummary = {
  timezone: string;
  today: { date: string; seconds: number };
  week: { startDate: string; endDate: string; seconds: number };
  allTimeSeconds: number;
  currentStreak: number;
  longestStreak: number;
  heatmap: { from: string; to: string; days: Array<{ date: string; seconds: number }> };
  trackingNote: string | null;
};

export type ActivityDayDetail = {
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

export type ActivityBook = {
  bookId: string;
  title: string;
  author: string | null;
  format: "pdf" | "epub";
  percentComplete: number | null;
  completed: boolean;
  pdfProgress: { savedPage: number; totalPages: number } | null;
};

export type ActivityBooks = {
  completedBookCount: number;
  pdfProgress: { savedPages: number; totalPages: number; bookCount: number };
  books: Array<ActivityBook>;
};

export type ActivitySettings = {
  readingTimezone: string | null;
  shareReadingActivity: boolean;
  showcaseEnabled: boolean;
};

export function useActivitySummary() {
  return useQuery({
    queryKey: activitySummaryKey,
    queryFn: () => api<ActivitySummary>("/activity/summary"),
    staleTime: ACTIVITY_STALE_MS,
  });
}

export function useActivityBooks() {
  return useQuery({
    queryKey: activityBooksKey,
    queryFn: () => api<ActivityBooks>("/activity/books"),
    staleTime: ACTIVITY_STALE_MS,
  });
}

export function useActivityDay(date: string | null) {
  return useQuery({
    queryKey: activityDayKey(date ?? ""),
    queryFn: () => api<ActivityDayDetail>(`/activity/days/${date}`),
    enabled: Boolean(date),
    staleTime: ACTIVITY_STALE_MS,
  });
}

export function invalidateActivityAfterProgress(queryClient: QueryClient) {
  // The shelf shows progress and "last read" too
  void queryClient.invalidateQueries({ queryKey: ["books"] });
  void queryClient.invalidateQueries({ queryKey: activitySummaryKey });
  void queryClient.invalidateQueries({ queryKey: activityDayKeyPrefix });
  void queryClient.invalidateQueries({ queryKey: activityBooksKey });
  void queryClient.invalidateQueries({ queryKey: readingGoalKey });
}

export function invalidateActivityAfterBookDelete(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: activitySummaryKey });
  void queryClient.invalidateQueries({ queryKey: activityDayKeyPrefix });
  void queryClient.invalidateQueries({ queryKey: activityBooksKey });
  void queryClient.invalidateQueries({ queryKey: readingGoalKey });
}

export function invalidateActivityAfterTimezoneChange(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: activitySettingsKey });
  void queryClient.invalidateQueries({ queryKey: activitySummaryKey });
  void queryClient.invalidateQueries({ queryKey: activityDayKeyPrefix });
  void queryClient.invalidateQueries({ queryKey: reviewTodayKey });
  void queryClient.invalidateQueries({ queryKey: readingGoalKey });
}

let timezoneInitialization: Promise<void> | null = null;

/** Save the browser timezone only when the account has none. Shared by Home and Analytics. */
export function initializeAccountTimezone(queryClient: QueryClient): Promise<void> {
  if (timezoneInitialization) {
    return timezoneInitialization;
  }
  const detected = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  timezoneInitialization = (async () => {
    try {
      const settings = await queryClient.fetchQuery({
        queryKey: activitySettingsKey,
        queryFn: () => api<ActivitySettings>("/activity/settings"),
      });
      if (settings.readingTimezone) {
        return;
      }
      // Re-read immediately before writing so a timezone saved meanwhile is kept.
      const latest = await api<ActivitySettings>("/activity/settings");
      if (latest.readingTimezone) {
        queryClient.setQueryData(activitySettingsKey, latest);
        return;
      }
      const saved = await api<ActivitySettings>("/activity/settings", {
        method: "PATCH",
        body: { readingTimezone: detected },
      });
      queryClient.setQueryData(activitySettingsKey, saved);
      invalidateActivityAfterTimezoneChange(queryClient);
    } catch {
      // Non-fatal: summary still loads with the UTC fallback.
      timezoneInitialization = null;
    }
  })();
  return timezoneInitialization;
}

export function useInitializeAccountTimezone() {
  const queryClient = useQueryClient();
  useEffect(() => {
    void initializeAccountTimezone(queryClient);
  }, [queryClient]);
}
