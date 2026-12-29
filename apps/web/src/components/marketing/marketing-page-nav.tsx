"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MARKETING_PAGES } from "./marketing-pages";

/** Desktop links between the public pages; the open page is marked. */
export function MarketingPageNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Readshelf pages" className="hidden items-center gap-1 lg:flex">
      {MARKETING_PAGES.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={pathname === href ? "page" : undefined}
          className="rounded-r5-md text-r5-fg-muted hover:bg-r5-muted hover:text-r5-fg aria-[current]:bg-r5-muted aria-[current]:text-r5-fg inline-flex h-9 items-center px-3 text-[14px] font-medium transition-colors duration-150 focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none"
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
