"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ChevronRight, Search } from "lucide-react";
import { MobileBar } from "@/components/app-shell/mobile-bar";
import { SectionSearch, useSectionSearch } from "@/components/app-shell/section-search";
import { SectionBody } from "@/components/settings/section-body";
import { findSettingsSection, matchSettingsSections } from "@/components/settings/sections";
import type { SettingsSlug } from "@/components/settings/sections";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Sections opened from the index in this tab, so their back button can return through history. */
const openedFromIndex = new Set<SettingsSlug>();

export function SettingsHeader({ ref }: { ref?: React.Ref<HTMLHeadingElement> }) {
  return (
    <header>
      <h1
        ref={ref}
        tabIndex={-1}
        className="font-sans text-[28px] leading-[1.2] font-semibold tracking-[-0.025em] text-r5-fg outline-none"
      >
        Settings
      </h1>
      <p className="mt-1.5 text-[14px] text-r5-fg-muted">Make Readshelf feel right for you.</p>
    </header>
  );
}

export function SearchStatus({ searching, count }: { searching: boolean; count: number }) {
  return (
    <p role="status" className="sr-only">
      {searching ? `${count} ${count === 1 ? "section" : "sections"} found` : ""}
    </p>
  );
}

export function NoSettingsMatch({ query, onClear }: { query: string; onClear: () => void }) {
  return (
    <div className="mx-auto mt-16 max-w-md text-center lg:mt-24">
      <span
        aria-hidden="true"
        className="mx-auto flex size-12 items-center justify-center rounded-full bg-r5-muted text-r5-fg-muted"
      >
        <Search className="size-5" strokeWidth={1.75} />
      </span>
      <h2 className="mt-4 text-[16px] font-semibold break-words text-r5-fg">
        No settings match &ldquo;{query.trim()}&rdquo;
      </h2>
      <p className="mt-2 text-[14px] text-r5-fg-muted">
        Try a section name, such as Reading or Appearance.
      </p>
      <Button variant="outline" size="lg" className="mt-6" onClick={onClear}>
        Clear search
      </Button>
    </div>
  );
}

/** Phone and tablet /settings: search, then one row per section. */
export function SettingsIndex() {
  const { query, setQuery } = useSectionSearch();
  const matches = matchSettingsSections(query);
  const searching = query.trim() !== "";
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Coming back from a section, move screen readers to this screen's heading.
  useEffect(() => {
    if (openedFromIndex.size > 0) {
      headingRef.current?.focus({ preventScroll: true });
    }
  }, []);

  return (
    <div className="mx-auto w-full max-w-[720px]">
      <SettingsHeader ref={headingRef} />
      <SectionSearch variant="page" className="mt-6" />
      <SearchStatus searching={searching} count={matches.length} />

      {searching && matches.length === 0 ? (
        <NoSettingsMatch query={query} onClear={() => setQuery("")} />
      ) : (
        <nav
          aria-label="Settings sections"
          className="mt-6 overflow-hidden rounded-r5-lg border border-r5-border bg-r5-surface"
        >
          <ul className="divide-y divide-r5-border">
            {matches.map(({ slug, label, summary }) => (
              <li key={slug}>
                <Link
                  href={`/settings/${slug}`}
                  onNavigate={() => openedFromIndex.add(slug)}
                  className="flex min-h-16 items-center justify-between gap-3 px-4 py-3 transition-colors duration-150 hover:bg-r5-muted/60 focus-visible:bg-r5-muted/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-r5-accent motion-reduce:transition-none"
                >
                  <span className="min-w-0">
                    <span
                      className={cn(
                        "block text-[15px] font-medium",
                        slug === "danger" ? "text-r5-danger" : "text-r5-fg",
                      )}
                    >
                      {label}
                    </span>
                    <span className="mt-0.5 block truncate text-[13px] text-r5-fg-muted">
                      {summary}
                    </span>
                  </span>
                  <ChevronRight
                    className="size-4 shrink-0 text-r5-fg-muted"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}

/** Phone and tablet /settings/<section>: back bar, then that section on its own. */
export function SettingsSubScreen({ slug }: { slug: SettingsSlug }) {
  const section = findSettingsSection(slug)!;
  return (
    <div className="mx-auto w-full max-w-[720px]">
      <MobileBar
        title={section.label}
        backHref="/settings"
        backLabel="Back to settings"
        cameFromBackHref={() => openedFromIndex.has(slug)}
      />
      <div id={`settings-${slug}`}>
        {section.description ? (
          <p className="mb-4 text-[14px] leading-[1.55] text-r5-fg-muted">{section.description}</p>
        ) : null}
        <SectionBody slug={slug} />
      </div>
    </div>
  );
}
