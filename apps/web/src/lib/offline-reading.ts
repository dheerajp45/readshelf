"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { invalidateActivityAfterProgress } from "@/lib/activity-queries";
import { api } from "@/lib/api";
import type { Book } from "@/lib/api";
import type { ProgressPayload } from "@/lib/progress";
import { queryKeys } from "@/lib/queries";

/* ---------- Past logs (D114) ---------- */

export type OfflineLogEntry = {
  id: string;
  /** Calendar day in the account timezone */
  date: string;
  minutes: number | null;
  note: string | null;
  page: number | null;
  /** Page typed from the paper copy, when it was logged that way */
  paperPage: number | null;
  percent: number;
};

export const offlineLogsKey = (bookId: string) => ["offline-logs", bookId] as const;

export function useOfflineLogs(bookId: string, enabled = true) {
  return useQuery({
    queryKey: offlineLogsKey(bookId),
    queryFn: () =>
      api<{ logs: Array<OfflineLogEntry>; paperPages: number | null }>(
        `/books/${bookId}/offline-logs`,
      ),
    enabled,
    staleTime: 0,
  });
}

/** Show the new place on the shelf at once, then refetch everything a log touches. */
export function applyLogResult(
  queryClient: QueryClient,
  bookId: string,
  progress: ProgressPayload | null,
  paperPages?: number,
) {
  queryClient.setQueryData<Array<Book>>(queryKeys.books, (books) =>
    books?.map((b) =>
      b.id === bookId
        ? {
            ...b,
            ...(paperPages ? { paperPages } : {}),
            percentComplete: progress?.percentComplete ?? 0,
            currentPosition: progress?.currentPosition ?? null,
            progressUpdatedAt: progress?.updatedAt ?? null,
          }
        : b,
    ),
  );
  void queryClient.invalidateQueries({ queryKey: queryKeys.books });
  void queryClient.invalidateQueries({ queryKey: offlineLogsKey(bookId) });
  invalidateActivityAfterProgress(queryClient);
}

/* ---------- Timer: one per browser, kept across reloads (D114) ---------- */

export type OfflineTimer = { bookId: string; startedAt: number };

const TIMER_KEY = "readshelf:offline-timer";
const listeners = new Set<() => void>();

export function parseOfflineTimer(raw: string | null): OfflineTimer | null {
  if (!raw) {
    return null;
  }
  try {
    const value = JSON.parse(raw) as Partial<OfflineTimer> | null;
    return typeof value?.bookId === "string" && Number.isFinite(value.startedAt)
      ? { bookId: value.bookId, startedAt: value.startedAt as number }
      : null;
  } catch {
    return null;
  }
}

function readRaw(): string | null {
  try {
    return localStorage.getItem(TIMER_KEY);
  } catch {
    return null;
  }
}

function writeRaw(value: string | null): boolean {
  try {
    if (value === null) {
      localStorage.removeItem(TIMER_KEY);
    } else {
      localStorage.setItem(TIMER_KEY, value);
    }
  } catch {
    return false;
  }
  listeners.forEach((listener) => listener());
  return true;
}

/** False when the browser blocks storage, so the caller can say so. */
export function startOfflineTimer(bookId: string): boolean {
  return writeRaw(JSON.stringify({ bookId, startedAt: Date.now() } satisfies OfflineTimer));
}

export function clearOfflineTimer() {
  writeRaw(null);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function useOfflineTimer(): OfflineTimer | null {
  const raw = useSyncExternalStore(subscribe, readRaw, () => null);
  return useMemo(() => parseOfflineTimer(raw), [raw]);
}

/** Whole minutes to log: at least 1, at most a day. */
export function timerMinutes(startedAt: number, now: number): number {
  return Math.min(24 * 60, Math.max(1, Math.round((now - startedAt) / 60_000)));
}

/** "4:05" or "1:02:09" */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/** Current time, ticking once a second. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}
