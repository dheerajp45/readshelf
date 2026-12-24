import Link from "next/link";
import { LibraryBig } from "lucide-react";
import { cn } from "@/lib/utils";

/** Round 5 wordmark: 28x28 ink-blue accent badge with library icon + Geist 15px/600 name. */
export function Brand({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center gap-2.5 rounded-r5-md font-sans text-[15px] font-semibold tracking-[-0.01em] text-r5-fg",
        "focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="inline-flex size-7 shrink-0 items-center justify-center rounded-r5-md bg-r5-accent text-r5-on-accent"
      >
        <LibraryBig className="size-4" strokeWidth={1.75} />
      </span>
      Readshelf
    </Link>
  );
}
