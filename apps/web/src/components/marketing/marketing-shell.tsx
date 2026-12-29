import type { ReactNode } from "react";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { LandingHeaderActions } from "@/components/landing/landing-auth-actions";
import { LandingMobileMenu } from "@/components/landing/landing-mobile-menu";
import { MarketingPageNav } from "./marketing-page-nav";
import { MARKETING_PAGES } from "./marketing-pages";

/** Signed-out header (72px, sticky, solid ground). The landing page passes its section links. */
export function MarketingHeader({
  nav,
  sections = false,
}: {
  nav?: ReactNode;
  sections?: boolean;
}) {
  return (
    <header className="border-r5-border bg-r5-bg sticky top-0 z-40 h-[72px] border-b">
      <div className="mx-auto grid h-full w-full max-w-[1200px] grid-cols-[1fr_auto] items-center gap-4 px-5 sm:px-8 lg:grid-cols-[1fr_auto_1fr] lg:px-10">
        <div className="justify-self-start">
          <Brand className="min-h-11" />
        </div>

        {nav ?? <MarketingPageNav />}

        <div className="hidden items-center gap-2 justify-self-end sm:flex">
          <ThemeToggle />
          <LandingHeaderActions />
        </div>

        <div className="flex items-center gap-1 justify-self-end sm:hidden">
          <ThemeToggle className="size-11" />
          <LandingMobileMenu sections={sections} />
        </div>
      </div>
    </header>
  );
}

const FOOTER_LINK =
  "rounded-r5-sm hover:text-r5-fg inline-flex min-h-11 min-w-11 items-center transition-colors duration-150 focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none sm:min-h-0";

export function MarketingFooter() {
  return (
    <footer className="border-r5-border border-t">
      <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-x-8 gap-y-4 px-5 py-7 text-[14px] sm:px-8 lg:px-10">
        <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <span className="text-r5-fg font-semibold">Readshelf</span>
          <span className="text-r5-fg-muted">A private reading library.</span>
        </p>
        <div className="flex flex-wrap items-center gap-x-10 gap-y-2">
          <nav
            aria-label="Product"
            className="text-r5-fg-muted flex flex-wrap items-center gap-x-6"
          >
            {MARKETING_PAGES.map(({ href, label }) => (
              <Link key={href} className={FOOTER_LINK} href={href}>
                {label}
              </Link>
            ))}
          </nav>
          <nav aria-label="Legal" className="text-r5-fg-muted flex items-center gap-6">
            <Link className={FOOTER_LINK} href="/terms">
              Terms
            </Link>
            <Link className={FOOTER_LINK} href="/privacy">
              Privacy
            </Link>
            <Link className={FOOTER_LINK} href="/report">
              Report
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}

/** Structured data for search engines. `<` is escaped so page text can never close the script. */
export function JsonLd({
  data,
}: {
  data: Record<string, unknown> | Array<Record<string, unknown>>;
}) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replaceAll("<", String.raw`\u003c`) }}
    />
  );
}
