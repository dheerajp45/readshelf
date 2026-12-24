"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSectionSearch } from "@/components/app-shell/section-search";
import { SectionBody } from "@/components/settings/section-body";
import {
  SETTINGS_SECTIONS,
  findSettingsSectionByHash,
  matchSettingsSections,
} from "@/components/settings/sections";
import type { SettingsSlug } from "@/components/settings/sections";
import {
  NoSettingsMatch,
  SearchStatus,
  SettingsHeader,
  SettingsIndex,
  SettingsSubScreen,
} from "@/components/settings/settings-screens";
import { SettingsSection } from "@/components/settings/settings-ui";
import { cn } from "@/lib/utils";

/** Tailwind's `lg`: the single page with the side nav. Below it, an index and one screen each. */
const DESKTOP_QUERY = "(min-width: 64rem)";

const sectionIds = SETTINGS_SECTIONS.map(({ slug }) => `settings-${slug}`);

function subscribeDesktop(callback: () => void) {
  const media = window.matchMedia(DESKTOP_QUERY);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function subscribeHash(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

/**
 * Chooses what /settings and /settings/<section> show at this width, and moves old or
 * cross-width links to the right place:
 * - desktop /settings/<s> goes to /settings#settings-<s>
 * - phone /settings#settings-<s> goes to /settings/<s>
 * - phone /settings?deleteAccount=1 (Google reauth return) goes to /settings/danger
 * The query string is always carried over.
 */
export function SettingsView({ section }: { section?: SettingsSlug }) {
  const router = useRouter();
  const params = useSearchParams();
  // The app shell renders a skeleton until the session loads, so this never runs on the server.
  const desktop = useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => false,
  );
  const hash = useSyncExternalStore(
    subscribeHash,
    () => window.location.hash,
    () => "",
  );
  const linked =
    findSettingsSectionByHash(hash)?.slug ??
    (params.get("deleteAccount") === "1" ? "danger" : undefined);
  const redirecting = desktop ? section !== undefined : section === undefined && !!linked;

  useEffect(() => {
    if (!redirecting) {
      return;
    }
    const { search } = window.location;
    router.replace(
      desktop ? `/settings${search}#settings-${section}` : `/settings/${linked}${search}`,
    );
  }, [redirecting, desktop, section, linked, router]);

  if (redirecting) {
    return null;
  }
  if (desktop) {
    return <SettingsPage />;
  }
  return section ? <SettingsSubScreen slug={section} /> : <SettingsIndex />;
}

/**
 * Brings `#settings-<section>` into view. Panels above it grow as their data arrives, so keep
 * it in place for a few seconds or until the person does anything.
 */
function useScrollToLinkedSection(onFound: (id: string) => void) {
  const containerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = containerRef.current;
    const linked = findSettingsSectionByHash(window.location.hash);
    if (!container || !linked) {
      return;
    }
    const id = `settings-${linked.slug}`;
    const target = container.querySelector(`#${id}`);
    if (!target) {
      return;
    }
    const events = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    const observer = new ResizeObserver(() => {
      target.scrollIntoView({ block: "start" });
      onFound(id);
    });
    const stop = () => {
      observer.disconnect();
      window.clearTimeout(timer);
      for (const event of events) {
        window.removeEventListener(event, stop);
      }
    };
    const timer = window.setTimeout(stop, 4000);
    for (const event of events) {
      window.addEventListener(event, stop, { passive: true });
    }
    observer.observe(container);
    return stop;
  }, [onFound]);
  return containerRef;
}

/** `shown` changes when the search filters sections, which moves what is on screen. */
function useActiveSection(shown: string) {
  const [active, setActive] = useState<string>(sectionIds[0]);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      let current: string = shown.split(" ")[0];
      for (const id of sectionIds) {
        const element = document.getElementById(id);
        if (element && !element.hidden && element.getBoundingClientRect().top <= 160) {
          current = id;
        }
      }
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) {
        frame = window.requestAnimationFrame(update);
      }
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) {
        window.cancelAnimationFrame(frame);
      }
    };
  }, [shown]);

  return [active, setActive] as const;
}

function SectionNavLink({
  id,
  label,
  active,
  danger,
  onSelect,
}: {
  id: string;
  label: string;
  active: boolean;
  danger?: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <a
      href={`#${id}`}
      aria-current={active ? "location" : undefined}
      onClick={() => onSelect(id)}
      className={cn(
        "relative inline-flex h-9 w-full items-center rounded-r5-md px-3 text-[14px] font-medium transition-colors duration-150 motion-reduce:transition-none",
        "focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none",
        active
          ? "bg-r5-muted text-r5-fg"
          : danger
            ? "text-r5-danger hover:bg-r5-danger-soft/60"
            : "text-r5-fg-muted hover:bg-r5-muted/60 hover:text-r5-fg",
      )}
    >
      {active ? (
        <span
          aria-hidden="true"
          className={cn(
            "absolute top-1.5 bottom-1.5 left-0 w-[3px] rounded-r-[2px]",
            danger ? "bg-r5-danger" : "bg-r5-accent",
          )}
        />
      ) : null}
      {label}
    </a>
  );
}

function SettingsPage() {
  const { query, setQuery } = useSectionSearch();
  const matches = matchSettingsSections(query).map(({ slug }) => slug);
  const searching = query.trim() !== "";
  const shows = (slug: SettingsSlug) => matches.includes(slug);
  const mainMatches = SETTINGS_SECTIONS.filter(({ slug }) => slug !== "danger" && shows(slug));
  const [active, setActive] = useActiveSection(matches.map((slug) => `settings-${slug}`).join(" "));
  const containerRef = useScrollToLinkedSection(setActive);

  return (
    <div className="w-full">
      <SettingsHeader />
      <SearchStatus searching={searching} count={matches.length} />

      {searching && matches.length === 0 ? (
        <NoSettingsMatch query={query} onClear={() => setQuery("")} />
      ) : null}

      <div
        ref={containerRef}
        hidden={matches.length === 0}
        className="mt-10 flex items-start gap-16"
      >
        <nav
          aria-label="Settings sections"
          className="sticky top-8 flex w-[192px] shrink-0 flex-col gap-0.5"
        >
          {mainMatches.map(({ slug, label }) => (
            <SectionNavLink
              key={slug}
              id={`settings-${slug}`}
              label={label}
              active={active === `settings-${slug}`}
              onSelect={setActive}
            />
          ))}
          {mainMatches.length > 0 && shows("danger") ? (
            <div className="my-2 h-px bg-r5-border" aria-hidden="true" />
          ) : null}
          {shows("danger") ? (
            <SectionNavLink
              id="settings-danger"
              label="Danger zone"
              active={active === "settings-danger"}
              danger
              onSelect={setActive}
            />
          ) : null}
        </nav>

        <div className="w-full min-w-0 max-w-[720px] space-y-14">
          {SETTINGS_SECTIONS.map(({ slug, label, description }) => (
            <SettingsSection
              key={slug}
              id={`settings-${slug}`}
              hidden={!shows(slug)}
              title={label}
              description={description}
              className={slug === "danger" ? "border-t border-r5-border pt-8" : undefined}
            >
              <SectionBody slug={slug} />
            </SettingsSection>
          ))}
        </div>
      </div>
    </div>
  );
}
