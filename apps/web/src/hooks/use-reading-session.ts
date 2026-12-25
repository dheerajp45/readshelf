"use client";

import { useEffect } from "react";
import { readerApi } from "@/components/reader/reader-api";
import { newIdempotencyKey } from "@/lib/idempotency";

/** Visible check-in cadence (D109). */
const CHECKPOINT_MS = 60_000;
/** Retry a failed start while the tab stays visible. */
const START_RETRY_MS = 5000;
/** Retry a missed check-in soon: the server closes a session after a 150 s gap. */
const CHECKPOINT_RETRY_MS = 10_000;

type SessionState = {
  id: string;
  clientSessionKey: string;
  sequence: number;
};

/** Mutable bag so TypeScript does not narrow across awaits. */
type SessionBag = {
  cancelled: boolean;
  starting: boolean;
  state: SessionState | null;
  clientSessionKey: string;
};

function newClientSessionKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return newIdempotencyKey();
}

/**
 * Start tracking only when the reader is ready and the tab is visible.
 * Check in every 60s, sooner after a miss; stop on hide / leave with a final keepalive attempt (D109).
 * Failures never block reading.
 */
export function useReadingSession(bookId: string, ready: boolean) {
  useEffect(() => {
    if (!ready) {
      return;
    }

    const bag: SessionBag = {
      cancelled: false,
      starting: false,
      state: null,
      clientSessionKey: newClientSessionKey(),
    };
    /** Avoid control-flow narrowing of `bag.state` across awaits. */
    const readState = (): SessionState | null => bag.state;
    let checkpointTimer: ReturnType<typeof setTimeout> | null = null;
    let startRetryTimer: ReturnType<typeof setTimeout> | null = null;
    let generation = 0;
    /** Same key while the same check-in is retried. */
    let checkpointKey = { sessionId: "", sequence: 0, key: "" };

    const clearCheckpointTimer = () => {
      if (checkpointTimer) {
        clearTimeout(checkpointTimer);
        checkpointTimer = null;
      }
    };

    const clearStartRetry = () => {
      if (startRetryTimer) {
        clearTimeout(startRetryTimer);
        startRetryTimer = null;
      }
    };

    const scheduleStartRetry = () => {
      clearStartRetry();
      if (bag.cancelled || document.visibilityState !== "visible" || readState() || bag.starting) {
        return;
      }
      startRetryTimer = setTimeout(() => {
        startRetryTimer = null;
        void start();
      }, START_RETRY_MS);
    };

    const endById = async (id: string, keepalive: boolean) => {
      try {
        await readerApi(`/books/${bookId}/sessions/${id}/end`, {
          method: "POST",
          body: {},
          idempotencyKey: newIdempotencyKey(),
          keepalive,
        });
      } catch {
        // ignore
      }
    };

    const end = async (keepalive: boolean) => {
      clearCheckpointTimer();
      clearStartRetry();
      const current = readState();
      bag.state = null;
      generation += 1;
      bag.clientSessionKey = newClientSessionKey();
      bag.starting = false;
      if (!current) {
        return;
      }
      await endById(current.id, keepalive);
    };

    const armCheckpointTimer = (delay = CHECKPOINT_MS) => {
      clearCheckpointTimer();
      checkpointTimer = setTimeout(() => void checkpoint(), delay);
    };

    const start = async () => {
      if (bag.cancelled || document.visibilityState !== "visible") {
        return;
      }
      if (readState() || bag.starting) {
        return;
      }
      bag.starting = true;
      clearStartRetry();
      const keyForThisAttempt = bag.clientSessionKey;
      const attemptGeneration = generation;
      try {
        const { session } = await readerApi<{
          session: { id: string; checkpointSeq?: number };
        }>(`/books/${bookId}/sessions`, {
          method: "POST",
          body: { clientSessionKey: keyForThisAttempt },
          idempotencyKey: newIdempotencyKey(),
        });
        if (
          bag.cancelled ||
          attemptGeneration !== generation ||
          document.visibilityState !== "visible"
        ) {
          // Late response after hide/unmount — close the row; do not adopt it.
          void endById(session.id, true);
          return;
        }
        // Another start may have won while we awaited; close the late duplicate.
        const already = readState();
        if (already) {
          if (already.id !== session.id) {
            void endById(session.id, true);
          }
          return;
        }
        bag.state = {
          id: session.id,
          clientSessionKey: keyForThisAttempt,
          sequence: session.checkpointSeq ?? 0,
        };
        armCheckpointTimer();
      } catch {
        // Retry after releasing the in-flight flag below.
      } finally {
        if (attemptGeneration === generation) {
          bag.starting = false;
          scheduleStartRetry();
        }
      }
    };

    const checkpoint = async () => {
      const current = readState();
      if (!current || bag.cancelled || document.visibilityState !== "visible") {
        return;
      }
      const nextSeq = current.sequence + 1;
      const sessionId = current.id;
      if (checkpointKey.sessionId !== sessionId || checkpointKey.sequence !== nextSeq) {
        checkpointKey = { sessionId, sequence: nextSeq, key: newIdempotencyKey() };
      }
      try {
        const result = await readerApi<{
          session: { id: string; checkpointSeq: number; endedAt: string | null };
          closedForGap?: boolean;
        }>(`/books/${bookId}/sessions/${sessionId}/checkpoint`, {
          method: "POST",
          body: { sequence: nextSeq },
          idempotencyKey: checkpointKey.key,
        });
        if (bag.cancelled) {
          return;
        }
        // Stale response for a session we already left.
        const latest = readState();
        if (!latest || latest.id !== sessionId) {
          return;
        }
        if (result.closedForGap || result.session.endedAt) {
          bag.state = null;
          clearCheckpointTimer();
          bag.clientSessionKey = newClientSessionKey();
          void start();
          return;
        }
        bag.state = {
          ...latest,
          sequence: Math.max(latest.sequence, result.session.checkpointSeq),
        };
        armCheckpointTimer();
      } catch {
        if (!bag.cancelled && readState()?.id === sessionId) {
          armCheckpointTimer(CHECKPOINT_RETRY_MS);
        }
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        // Invalidate in-flight start adoption; end any adopted session.
        void end(true);
      } else {
        void start();
      }
    };

    const onPageHide = () => {
      void end(true);
    };

    if (document.visibilityState === "visible") {
      void start();
    }
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);

    return () => {
      bag.cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      clearCheckpointTimer();
      clearStartRetry();
      const current = readState();
      bag.state = null;
      bag.starting = false;
      if (current) {
        void endById(current.id, true);
      }
    };
  }, [bookId, ready]);
}
