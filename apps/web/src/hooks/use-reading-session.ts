"use client";

import { useEffect, useRef } from "react";
import { api } from "@/lib/api";
import { newIdempotencyKey } from "@/lib/idempotency";

/** Visible check-in cadence (D109). */
const CHECKPOINT_MS = 60_000;

type SessionState = {
  id: string;
  clientSessionKey: string;
  sequence: number;
};

function newClientSessionKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return newIdempotencyKey();
}

/**
 * Start tracking only when the reader is ready and the tab is visible.
 * Check in every 60s; stop on hide / leave with a final keepalive attempt (D109).
 * Failures never block reading.
 */
export function useReadingSession(bookId: string, ready: boolean) {
  const stateRef = useRef<SessionState | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startingRef = useRef(false);
  const generationRef = useRef(0);

  useEffect(() => {
    if (!ready) {
      return;
    }
    const generation = ++generationRef.current;
    let cancelled = false;

    const clearTimer = () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };

    const isCurrent = () => !cancelled && generation === generationRef.current;

    const start = async () => {
      if (!isCurrent() || document.visibilityState !== "visible") {
        return;
      }
      if (stateRef.current || startingRef.current) {
        return;
      }
      startingRef.current = true;
      const clientSessionKey = newClientSessionKey();
      try {
        const { session } = await api<{
          session: { id: string; checkpointSeq?: number };
        }>(`/books/${bookId}/sessions`, {
          method: "POST",
          body: { clientSessionKey },
          idempotencyKey: newIdempotencyKey(),
        });
        if (!isCurrent()) {
          // Late response after unmount/hide — end the row we just created.
          void endById(session.id, clientSessionKey, true);
          return;
        }
        stateRef.current = {
          id: session.id,
          clientSessionKey,
          sequence: session.checkpointSeq ?? 0,
        };
        armTimer();
      } catch {
        // Non-fatal
      } finally {
        startingRef.current = false;
      }
    };

    const checkpoint = async () => {
      const state = stateRef.current;
      if (!state || !isCurrent() || document.visibilityState !== "visible") {
        return;
      }
      const nextSeq = state.sequence + 1;
      try {
        const result = await api<{
          session: { id: string; checkpointSeq: number; endedAt: string | null };
          closedForGap?: boolean;
        }>(`/books/${bookId}/sessions/${state.id}/checkpoint`, {
          method: "POST",
          body: { sequence: nextSeq },
          idempotencyKey: newIdempotencyKey(),
        });
        if (!isCurrent()) {
          return;
        }
        if (result.closedForGap || result.session.endedAt) {
          stateRef.current = null;
          clearTimer();
          // Connectivity returned — open a fresh session.
          void start();
          return;
        }
        if (stateRef.current?.id === state.id) {
          stateRef.current = {
            ...stateRef.current,
            sequence: Math.max(stateRef.current.sequence, result.session.checkpointSeq),
          };
        }
      } catch {
        // Missed check-in: keep trying on the next tick; gap rule closes on server if needed.
      }
    };

    const endById = async (id: string, _key: string, keepalive: boolean) => {
      try {
        await api(`/books/${bookId}/sessions/${id}/end`, {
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
      clearTimer();
      const state = stateRef.current;
      stateRef.current = null;
      if (!state) {
        return;
      }
      await endById(state.id, state.clientSessionKey, keepalive);
    };

    const armTimer = () => {
      clearTimer();
      timerRef.current = setInterval(() => {
        void checkpoint();
      }, CHECKPOINT_MS);
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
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
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      clearTimer();
      void end(true);
    };
  }, [bookId, ready]);
}
