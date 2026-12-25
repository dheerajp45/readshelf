"use client";

import { useEffect, useRef, useState } from "react";
import { useWaitedLong } from "@/hooks/use-waited-long";
import { useSession } from "@/lib/auth-client";
import { outageKind, sessionRetryDelay, sessionStatus } from "@/lib/session-status";

/** Waking normally takes under a minute. After this, stop promising that it will. */
const WAKING_LIMIT_MS = 75_000;

/** The session, plus an outage state that retries by itself and never counts as signed out (F5). */
export function useSessionGate() {
  const { data: session, error, isPending, refetch } = useSession();
  const status = sessionStatus({ data: session, error, isPending });
  const [outage, setOutage] = useState<ReturnType<typeof outageKind> | null>(null);
  const attempts = useRef(0);

  // Better Auth clears the error during a retry, so remember the outage until a real answer.
  const nextOutage =
    status === "unreachable" ? outageKind(error) : status === "loading" ? outage : null;
  if (nextOutage !== outage) {
    setOutage(nextOutage);
  }

  useEffect(() => {
    if (status === "signed-in" || status === "signed-out") {
      attempts.current = 0;
    }
    if (status !== "unreachable") {
      return;
    }
    const retry = () => void refetch();
    const timer = setTimeout(retry, sessionRetryDelay(attempts.current++));
    window.addEventListener("online", retry);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("online", retry);
    };
  }, [status, error, refetch]);

  const tooLong = useWaitedLong(nextOutage !== null, WAKING_LIMIT_MS);
  const slow = useWaitedLong(status === "loading" && nextOutage === null);

  return {
    session,
    status,
    /** First check still running after a few seconds */
    slow,
    outage: nextOutage && tooLong ? ("unreachable" as const) : nextOutage,
    retrying: status === "loading",
    refetch,
  };
}
