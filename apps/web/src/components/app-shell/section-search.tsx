"use client";

import {
  Suspense,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

/*
 * One search, scoped to the current section (D113). The typed text lives here so the
 * desktop top bar and the in-page mobile input stay in step, and `?q=` mirrors it so a
 * filtered Library, Highlights or Settings page survives reload and back.
 */

const URL_DEBOUNCE_MS = 200;

const SECTIONS = {
  "/library": { placeholder: "Search books", label: "Search books by title or author" },
  "/highlights": { placeholder: "Search highlights", label: "Search highlights and notes" },
  "/settings": { placeholder: "Search settings", label: "Search settings" },
} as const;

/** Home and Analytics have nothing to filter, so Enter takes the query to the Library. */
const ELSEWHERE = {
  placeholder: "Search books",
  label: "Search your library, then press Enter",
} as const;

function getSection(pathname: string) {
  return pathname in SECTIONS ? SECTIONS[pathname as keyof typeof SECTIONS] : null;
}

type SectionSearchValue = { query: string; setQuery: (value: string) => void };

const SectionSearchContext = createContext<SectionSearchValue | null>(null);

export function useSectionSearch(): SectionSearchValue {
  const value = useContext(SectionSearchContext);
  if (!value) {
    throw new Error("useSectionSearch needs a SectionSearchProvider");
  }
  return value;
}

export function SectionSearchProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [state, setState] = useState({ path: pathname, value: "" });
  // Text typed in one section never filters the next one, not even for a frame.
  const query = state.path === pathname ? state.value : "";
  const setQuery = useCallback(
    (value: string) => setState({ path: pathname, value }),
    [pathname],
  );
  const value = useMemo(() => ({ query, setQuery }), [query, setQuery]);

  return (
    <SectionSearchContext.Provider value={value}>
      {/* useSearchParams needs its own boundary so the shell still prerenders. */}
      <Suspense fallback={null}>
        <SearchUrlSync />
      </Suspense>
      {children}
    </SectionSearchContext.Provider>
  );
}

function SearchUrlSync() {
  const pathname = usePathname();
  const router = useRouter();
  const urlQuery = useSearchParams().get("q") ?? "";
  const { query, setQuery } = useSectionSearch();
  const synced = useRef({ path: "", value: "" });
  const searchable = getSection(pathname) !== null;

  // URL to input: first load, reload, back and forward, section changes.
  useEffect(() => {
    if (synced.current.path === pathname && synced.current.value === urlQuery) {
      return;
    }
    synced.current = { path: pathname, value: urlQuery };
    if (searchable) {
      setQuery(urlQuery);
    }
  }, [pathname, urlQuery, searchable, setQuery]);

  // Input to URL: debounced, and replaced so typing adds no history entries.
  useEffect(() => {
    if (!searchable || synced.current.path !== pathname || synced.current.value === query) {
      return;
    }
    const timer = window.setTimeout(() => {
      synced.current = { path: pathname, value: query };
      const params = new URLSearchParams(window.location.search);
      if (query) {
        params.set("q", query);
      } else {
        params.delete("q");
      }
      const search = params.toString();
      router.replace(`${pathname}${search ? `?${search}` : ""}${window.location.hash}`, {
        scroll: false,
      });
    }, URL_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [query, pathname, searchable, router]);

  return null;
}

function subscribeNever() {
  return () => {};
}

function getShortcutHint() {
  return /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K";
}

/** The visible section search input: the top bar on desktop, the in-page one on phones. */
export function findSectionSearchInput(): HTMLInputElement | null {
  const inputs = document.querySelectorAll<HTMLInputElement>("input[data-section-search]");
  return Array.from(inputs).find((input) => input.getClientRects().length > 0) ?? null;
}

export function SectionSearch({
  variant,
  className,
}: {
  variant: "bar" | "page";
  className?: string;
}) {
  const id = useId();
  const pathname = usePathname();
  const router = useRouter();
  const { query, setQuery } = useSectionSearch();
  const hint = useSyncExternalStore(subscribeNever, getShortcutHint, () => "Ctrl K");
  // SSR paints the field before React can keep a typed value; wait until hydration.
  const hydrated = useSyncExternalStore(subscribeNever, () => true, () => false);
  const section = getSection(pathname);
  const { placeholder, label } = section ?? ELSEWHERE;
  const bar = variant === "bar";

  return (
    <form
      role="search"
      aria-label={section ? label : "Search your library"}
      className={cn("relative", bar ? "w-[220px]" : "w-full", className)}
      onSubmit={(event) => {
        event.preventDefault();
        if (!section) {
          const term = query.trim();
          router.push(term ? `/library?q=${encodeURIComponent(term)}` : "/library");
        }
      }}
    >
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-r5-fg-muted"
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <input
        id={id}
        type="search"
        data-section-search=""
        autoComplete="off"
        enterKeyHint="search"
        aria-keyshortcuts="Control+K Meta+K"
        placeholder={placeholder}
        value={query}
        disabled={!hydrated}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Escape") {
            return;
          }
          event.preventDefault();
          if (query) {
            setQuery("");
          } else {
            event.currentTarget.blur();
          }
        }}
        className={cn(
          "w-full min-w-0 rounded-r5-md border border-r5-border-strong bg-r5-surface pl-9 text-r5-fg outline-none transition-colors duration-150 placeholder:text-r5-fg-subtle",
          "focus-visible:border-r5-accent focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)]",
          "[&::-webkit-search-cancel-button]:hidden",
          bar ? "h-9 pr-16 text-[14px]" : "h-11 pr-12 text-[16px]",
        )}
      />
      {query ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={(event) => {
            setQuery("");
            event.currentTarget.form?.querySelector("input")?.focus();
          }}
          className={cn(
            "absolute top-1/2 right-0 inline-flex -translate-y-1/2 items-center justify-center rounded-r5-md text-r5-fg-muted hover:text-r5-fg",
            "focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none",
            bar ? "size-9" : "size-11",
          )}
        >
          <X className="size-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      ) : bar ? (
        <kbd
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 rounded-[4px] border border-r5-border px-1.5 py-0.5 font-mono text-[11px] leading-none text-r5-fg-muted"
        >
          {hint}
        </kbd>
      ) : null}
    </form>
  );
}
