"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { invalidateActivityAfterProgress } from "@/lib/activity-queries";
import { api } from "@/lib/api";
import { PROGRESS_DEBOUNCE_MS } from "@/lib/progress";
import type { ProgressPayload, ProgressPosition, SaveStatus } from "@/lib/progress";

export type ReadingIntent = "read" | "skim";

type WriteOpts = {
  position: ProgressPosition;
  intentional: boolean;
  raiseFurthest: boolean;
  /** Intentional only: keep the furthest high-water mark (leaving Skim). */
  preserveFurthest?: boolean;
};

/**
 * Debounced progress writes (D022, D050, P008 = 3s, D102 skim).
 * Writes are serialized so a late auto-save cannot overwrite an intentional
 * go-back Save (D050).
 */
export function useProgressSaver(bookId: string) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [lastSaved, setLastSaved] = useState<ProgressPayload | null>(null);
  const [intent, setIntent] = useState<ReadingIntent>("read");

  const latestRef = useRef<ProgressPosition | null>(null);
  const dirtyRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bookIdRef = useRef(bookId);
  const intentRef = useRef<ReadingIntent>(intent);
  /** Serializes PUTs so intentional Save always runs after any in-flight auto-save. */
  const chainRef = useRef<Promise<unknown>>(Promise.resolve());
  /** Bumped to drop stale auto-saves that were queued before an intentional Save. */
  const epochRef = useRef(0);
  const failedWriteRef = useRef<WriteOpts | null>(null);

  useEffect(() => {
    bookIdRef.current = bookId;
  }, [bookId]);

  useEffect(() => {
    intentRef.current = intent;
  }, [intent]);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const enqueueWrite = useCallback((opts: WriteOpts) => {
    const epochAtSchedule = epochRef.current;
    const run = async (): Promise<ProgressPayload | null> => {
      // Drop auto-saves scheduled before an intentional Save invalidated them
      if (!opts.intentional && epochAtSchedule !== epochRef.current) {
        return null;
      }

      setStatus("saving");
      setError(null);
      try {
        const { progress, skippedCurrent } = await api<{
          progress: ProgressPayload;
          skippedCurrent?: boolean;
        }>(`/books/${bookIdRef.current}/progress`, {
          method: "PUT",
          body: {
            position: opts.position,
            intentional: opts.intentional,
            raiseFurthest: opts.intentional ? true : opts.raiseFurthest,
            preserveFurthest: opts.preserveFurthest ?? false,
          },
        });
        // Another intentional Save may have started while we were in flight
        if (!opts.intentional && epochAtSchedule !== epochRef.current) {
          return null;
        }
        setLastSaved(progress);
        invalidateActivityAfterProgress(queryClient);
        failedWriteRef.current = null;
        dirtyRef.current = latestRef.current !== opts.position;
        // Don't claim "Saved" when the server kept the old continue-here (D050)
        setStatus(skippedCurrent && !opts.intentional ? "idle" : "saved");
        return progress;
      } catch (error_) {
        if (!opts.intentional && epochAtSchedule !== epochRef.current) {
          return null;
        }
        const message = error_ instanceof Error ? error_.message : "Couldn't save progress.";
        failedWriteRef.current = opts;
        setError(message);
        setStatus("error");
        throw error_;
      }
    };

    const next = chainRef.current.then(run, run);
    chainRef.current = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }, [queryClient]);

  const scheduleAutoSave = useCallback(
    (position: ProgressPosition) => {
      latestRef.current = position;
      dirtyRef.current = true;
      setStatus((s) => (s === "saving" ? s : "pending"));
      clearTimer();
      timerRef.current = setTimeout(() => {
        const pos = latestRef.current;
        if (pos) {
          void enqueueWrite({
            position: pos,
            intentional: false,
            raiseFurthest: intentRef.current === "read",
          }).catch(() => {
            /* The save status provides a visible retry action. */
          });
        }
      }, PROGRESS_DEBOUNCE_MS);
    },
    [enqueueWrite],
  );

  const saveNow = useCallback(
    async (position?: ProgressPosition, opts?: { preserveFurthest?: boolean }) => {
      clearTimer();
      const pos = position ?? latestRef.current;
      if (!pos) {
        return null;
      }
      latestRef.current = pos;
      // Invalidate any auto-save already in the chain or about to land
      epochRef.current += 1;
      return enqueueWrite({
        position: pos,
        intentional: true,
        raiseFurthest: true,
        preserveFurthest: opts?.preserveFurthest,
      });
    },
    [enqueueWrite],
  );

  /**
   * Send the pending auto-save now. Resolves once every queued write has settled;
   * false means the pending place could not be saved.
   */
  const flushAuto = useCallback((): Promise<boolean> => {
    clearTimer();
    if (!dirtyRef.current || !latestRef.current) {
      return chainRef.current.then(() => true);
    }
    return enqueueWrite({
      position: latestRef.current,
      intentional: false,
      raiseFurthest: intentRef.current === "read",
    }).then(
      () => true,
      // The save status provides a visible retry action.
      () => false,
    );
  }, [enqueueWrite]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") {
        void flushAuto();
      }
    };
    const onPageHide = () => void flushAuto();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
      clearTimer();
    };
  }, [flushAuto]);

  /**
   * Accept progress the server wrote outside this saver (Log reading moved the place):
   * drop any queued auto-save of the old on-screen position so it can't undo the move.
   */
  const adoptServerProgress = useCallback((progress: ProgressPayload) => {
    clearTimer();
    epochRef.current += 1;
    dirtyRef.current = false;
    failedWriteRef.current = null;
    latestRef.current = progress.currentPosition;
    setLastSaved(progress);
    setError(null);
    setStatus("saved");
  }, []);

  const retry = useCallback(() => {
    const failed = failedWriteRef.current;
    if (failed || latestRef.current) {
      void enqueueWrite(
        failed ?? {
          position: latestRef.current!,
          intentional: false,
          raiseFurthest: intentRef.current === "read",
        },
      ).catch(() => {
        /* Retain the failure and let the reader retry again. */
      });
    }
  }, [enqueueWrite]);

  return {
    status,
    error,
    lastSaved,
    setLastSaved,
    adoptServerProgress,
    scheduleAutoSave,
    saveNow,
    retry,
    flushAuto,
    intent,
    setIntent,
  };
}
