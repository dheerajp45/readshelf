"use client";

import { useEffect, useState } from "react";

const NAV_LINKS = [
  { id: "reading", label: "Reading" },
  { id: "notes", label: "Notes" },
  { id: "across-devices", label: "Across devices" },
  { id: "analytics", label: "Analytics" },
] as const;

/** Desktop section links. The section crossing the upper part of the screen is marked. */
export function LandingNav() {
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    // The root is squeezed to a thin line 35% down the screen, so one section matches at a time.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          setCurrent((prev) => {
            if (isIntersecting) {
              return target.id;
            }
            return prev === target.id ? null : prev;
          });
        }
      },
      { rootMargin: "-35% 0px -64% 0px" },
    );
    for (const { id } of NAV_LINKS) {
      const section = document.getElementById(id);
      if (section) {
        observer.observe(section);
      }
    }
    return () => observer.disconnect();
  }, []);

  return (
    <nav aria-label="On this page" className="hidden items-center gap-1 lg:flex">
      {NAV_LINKS.map(({ id, label }) => (
        <a
          key={id}
          href={`#${id}`}
          aria-current={current === id ? "location" : undefined}
          className="lm-nav-link rounded-r5-md text-r5-fg-muted hover:bg-r5-muted hover:text-r5-fg aria-[current]:text-r5-fg relative inline-flex h-9 items-center px-3 text-[14px] font-medium transition-colors duration-150 focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none"
        >
          {label}
        </a>
      ))}
    </nav>
  );
}
