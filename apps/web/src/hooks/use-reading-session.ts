"use client";

import { useEffect, useRef } from "react";
import { api } from "@/lib/api";
import { newIdempotencyKey } from "@/lib/idempotency";

/** Idle end timeout (P014) — 30 minutes without visibility. */
const IDLE_MS = 30 * 60 * 1000;

/** Start a reading session on open; end on leave / idle (D047). */
export function useReadingSession(bookId: string, ready: boolean) {
  const sessionIdRef = useRef<string | null>(null);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!ready) {return;}
    let cancelled = false;

    const start = async () => {
      try {
        const { session } = await api<{ session: { id: string } }>(`/books/${bookId}/sessions`, {
          method: "POST",
          body: {},
          idempotencyKey: newIdempotencyKey(),
        });
        if (!cancelled) {sessionIdRef.current = session.id;}
      } catch {
        // Non-fatal — reading still works without the session row
      }
    };

    const end = async () => {
      const id = sessionIdRef.current;
      if (!id) {return;}
      sessionIdRef.current = null;
      try {
        await api(`/books/${bookId}/sessions/${id}/end`, {
          method: "POST",
          body: {},
          idempotencyKey: newIdempotencyKey(),
        });
      } catch {
        // ignore
      }
    };

    const resetIdle = () => {
      if (idleTimerRef.current) {clearTimeout(idleTimerRef.current);}
      idleTimerRef.current = setTimeout(() => {
        void end();
      }, IDLE_MS);
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        void end();
      } else if (!sessionIdRef.current) {
        void start().then(resetIdle);
      } else {
        resetIdle();
      }
    };

    void start().then(resetIdle);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", () => {
      void end();
    });

    return () => {
      cancelled = true;
      if (idleTimerRef.current) {clearTimeout(idleTimerRef.current);}
      document.removeEventListener("visibilitychange", onVisibility);
      void end();
    };
  }, [bookId, ready]);
}
