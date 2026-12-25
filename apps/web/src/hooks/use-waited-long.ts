"use client";

import { useEffect, useState } from "react";

/** The free server sleeps when idle; after this long, say that it is waking up. */
export const WAKING_NOTICE_MS = 4000;

/** True once `active` has stayed on for `ms`. */
export function useWaitedLong(active: boolean, ms: number = WAKING_NOTICE_MS): boolean {
  const [long, setLong] = useState(false);
  useEffect(() => {
    if (!active) {
      return;
    }
    const timer = setTimeout(() => setLong(true), ms);
    return () => {
      clearTimeout(timer);
      setLong(false);
    };
  }, [active, ms]);
  return active && long;
}
