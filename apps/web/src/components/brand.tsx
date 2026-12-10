import Link from "next/link";
import { cn } from "@/lib/utils";

/** Wordmark: a small open-book glyph + the name in the reading serif. */
export function Brand({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center gap-2 rounded-sm font-serif text-[17px] font-medium text-foreground",
        "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        className,
      )}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 text-brand-accent" fill="none">
        <path
          d="M12 6.5C10.2 5.2 7.6 4.6 4 4.75v13.5c3.6-.15 6.2.45 8 1.75 1.8-1.3 4.4-1.9 8-1.75V4.75c-3.6-.15-6.2.45-8 1.75Z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path d="M12 6.5V20" stroke="currentColor" strokeWidth="1.6" />
      </svg>
      Readshelf
    </Link>
  );
}
