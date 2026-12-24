"use client";

import type { ReactNode } from "react";
import { useEffect, useRef } from "react";

/** Longest landing sequence, including delays (see landing.css). */
const SEQUENCE_MS = 2600;

/**
 * Plays the landing animations inside it once, when it scrolls into view (D115).
 *
 * The server HTML is the finished picture, so it stays readable without JavaScript. Only blocks that
 * start below the screen are armed. The attribute is removed afterwards, so later re-renders inside
 * the block never replay it.
 */
export function PlayOnView({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    let timer: number | undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) {
          return;
        }
        const armed = el.dataset.motion === "armed";
        if (!armed && !entry.isIntersecting && entry.boundingClientRect.top > 0) {
          el.dataset.motion = "armed";
          return;
        }
        if (armed && !entry.isIntersecting) {
          return;
        }
        observer.disconnect();
        if (armed) {
          el.dataset.motion = "play";
          timer = window.setTimeout(() => delete el.dataset.motion, SEQUENCE_MS);
        }
      },
      { rootMargin: "0px 0px -22% 0px" },
    );
    observer.observe(el);

    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
      delete el.dataset.motion;
    };
  }, []);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
