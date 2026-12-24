"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";

/**
 * The 52px bar on phone sub-screens (R5MobileBar): back chevron, centred page heading.
 * It takes the heading focus on every visit, so screen readers announce the new screen.
 * Sits flush with the app shell's main padding.
 */
export function MobileBar({
  title,
  backHref,
  backLabel,
  cameFromBackHref,
}: {
  title: string;
  backHref: string;
  backLabel: string;
  /** True when the previous history entry is `backHref`, so going back keeps its state. */
  cameFromBackHref: () => boolean;
}) {
  const router = useRouter();
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <header className="sticky top-0 z-30 -mx-4 -mt-6 mb-6 grid h-[52px] grid-cols-[44px_1fr_44px] items-center border-b border-r5-border bg-r5-bg px-1">
      <Link
        href={backHref}
        replace
        aria-label={backLabel}
        onNavigate={(event) => {
          if (cameFromBackHref()) {
            event.preventDefault();
            router.back();
          }
        }}
        className="inline-flex size-11 items-center justify-center rounded-r5-md text-r5-fg transition-colors duration-150 hover:bg-r5-muted focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none motion-reduce:transition-none"
      >
        <ChevronLeft className="size-5" strokeWidth={1.75} aria-hidden="true" />
      </Link>
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="truncate text-center text-[16px] font-semibold tracking-[-0.01em] text-r5-fg outline-none"
      >
        {title}
      </h1>
    </header>
  );
}
