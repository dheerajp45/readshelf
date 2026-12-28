"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  ChartNoAxesCombined,
  Highlighter,
  Home,
  LibraryBig,
  LogOut,
  MonitorSmartphone,
  Settings,
} from "lucide-react";
import {
  SectionSearch,
  SectionSearchProvider,
  findSectionSearchInput,
} from "@/components/app-shell/section-search";
import { ServerOutage, WakingNotice } from "@/components/app-shell/server-status";
import { Brand } from "@/components/brand";
import { OfflineTimerBar } from "@/components/offline/offline-timer-bar";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useSessionGate } from "@/hooks/use-session-gate";
import { isLeaving, useSignOut } from "@/hooks/use-sign-out";
import { ApiError } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { claimBrowserData } from "@/lib/private-data";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/home", label: "Home", icon: Home },
  { href: "/library", label: "Library", icon: LibraryBig },
  { href: "/highlights", label: "Highlights", icon: Highlighter },
  { href: "/analytics", label: "Analytics", icon: ChartNoAxesCombined },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

function isNavActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return "?";
  }
  if (parts.length === 1) {
    return parts[0].charAt(0).toUpperCase();
  }
  return `${parts[0].charAt(0)}${parts.at(-1)!.charAt(0)}`.toUpperCase();
}

const subscribeNever = () => () => {};

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { session, status, slow, outage, retrying, refetch } = useSessionGate();
  const userId = session?.user.id;
  // Pages read browser settings while rendering, so they start after hydration, not after the session.
  const hydrated = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
  const focusSearchPendingRef = useRef(false);
  // Sub-screens (a settings section on a phone) use a back bar instead of the dock.
  const subScreen = pathname.startsWith("/settings/");

  // The proxy only checks that a cookie exists; if the session is actually gone, go to sign-in.
  // An outage is not a sign-out: it shows its own screen and retries (F5).
  useEffect(() => {
    if (status === "signed-out" && !isLeaving()) {
      queryClient.clear();
      router.replace(`/sign-in?next=${encodeURIComponent(pathname)}`);
    }
  }, [status, queryClient, router, pathname]);

  // Another account may have used this browser, or signed in from another tab.
  const loadedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!userId) {
      return;
    }
    claimBrowserData(userId);
    if (loadedFor.current && loadedFor.current !== userId) {
      void queryClient.resetQueries();
    }
    loadedFor.current = userId;
  }, [userId, queryClient]);

  // Pages load beside the session check, so a 401 from any of them re-checks the session.
  useEffect(() => {
    if (status !== "signed-in") {
      return;
    }
    return queryClient.getQueryCache().subscribe((event) => {
      if (
        event.type === "updated" &&
        event.action.type === "error" &&
        event.action.error instanceof ApiError &&
        event.action.error.status === 401
      ) {
        void refetch();
      }
    });
  }, [status, queryClient, refetch]);

  // Going back to a page the browser kept in memory must not show a signed-out person's shelf.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        void refetch();
      }
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, [refetch]);

  const focusSearch = useCallback(() => {
    const input = findSectionSearchInput();
    input?.focus();
    input?.select();
    return input !== null;
  }, []);

  // Complete a deferred focus after Ctrl+K sent a phone-width page to the Library.
  useEffect(() => {
    if (!focusSearchPendingRef.current || pathname !== "/library" || !session) {
      return;
    }
    const frame = requestAnimationFrame(() => {
      if (focusSearch()) {
        focusSearchPendingRef.current = false;
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname, session, focusSearch]);

  // Global Ctrl+K / Cmd+K: jump to the section search.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (
        !(event.ctrlKey || event.metaKey) ||
        event.altKey ||
        event.shiftKey ||
        event.key.toLowerCase() !== "k" ||
        isBusyElsewhere(event.target)
      ) {
        return;
      }
      event.preventDefault();
      if (!focusSearch()) {
        focusSearchPendingRef.current = true;
        router.push("/library");
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [focusSearch, router]);

  return (
    <SectionSearchProvider>
      <div className="flex min-h-dvh flex-col bg-r5-bg text-r5-fg">
        <TopBar pathname={pathname} />

        <main
          className={cn(
            "flex-1 px-4 pt-6 lg:mx-2 lg:mb-2 lg:min-h-[calc(100dvh-72px)] lg:rounded-r5-lg lg:border lg:border-r5-border lg:bg-r5-surface lg:px-10 lg:pt-8 lg:pb-12",
            subScreen ? "pb-12" : "pb-24",
          )}
        >
          <div className="mx-auto w-full max-w-[1120px]">
            {slow ? <WakingNotice className="mb-6" /> : null}
            {!hydrated || status === "signed-out" ? (
              <ShellSkeleton />
            ) : outage ? (
              <ServerOutage kind={outage} retrying={retrying} onRetry={() => void refetch()} />
            ) : (
              children
            )}
          </div>
        </main>

        {session ? <OfflineTimerBar aboveDock={!subScreen} /> : null}
        {subScreen ? null : <MobileDock pathname={pathname} />}
      </div>
    </SectionSearchProvider>
  );
}

/** Leave Ctrl+K alone while the person is typing elsewhere or a dialog or menu is open. */
function isBusyElsewhere(target: EventTarget | null) {
  if (!(target instanceof HTMLElement) || target.matches("[data-section-search]")) {
    return false;
  }
  if (target.closest('[role="dialog"], [role="alertdialog"], [role="menu"]')) {
    return true;
  }
  if (target instanceof HTMLInputElement) {
    return !["button", "checkbox", "radio", "range", "submit"].includes(target.type);
  }
  return target.isContentEditable || target.matches("textarea, select");
}

function TopBar({ pathname }: { pathname: string }) {
  return (
    <header className="hidden h-16 w-full shrink-0 grid-cols-[1fr_auto_1fr] items-center pr-5 pl-6 lg:grid">
      <div className="flex items-center justify-start">
        <Brand href="/home" />
      </div>

      <nav
        aria-label="Main"
        className="flex items-center gap-1 rounded-r5-pill border border-r5-nav-edge bg-r5-nav-bg p-1 shadow-r5-raised"
      >
        {NAV.map(({ href, label }) => {
          const active = isNavActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex h-[34px] items-center rounded-r5-pill px-4 text-[14px] whitespace-nowrap transition-colors duration-150",
                "focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none",
                active
                  ? "bg-r5-nav-active font-semibold text-r5-nav-active-ink"
                  : "font-medium text-r5-nav-ink hover:text-r5-nav-active",
              )}
            >
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="flex items-center justify-end gap-2">
        <SectionSearch variant="bar" />

        <ThemeToggle />

        <UserMenu />
      </div>
    </header>
  );
}

function MobileDock({ pathname }: { pathname: string }) {
  return (
    <nav
      aria-label="Main"
      className="fixed bottom-[max(20px,env(safe-area-inset-bottom))] left-1/2 z-40 flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-0.5 rounded-r5-pill border border-r5-nav-edge bg-r5-nav-bg p-1 shadow-r5-raised lg:hidden"
    >
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = isNavActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              // Phones: icon above name, so five names fit. Wider screens: side by side.
              "inline-flex min-h-12 min-w-11 flex-col items-center justify-center gap-0.5 rounded-r5-pill px-2 text-[11px] whitespace-nowrap transition-colors duration-150",
              "sm:min-h-11 sm:flex-row sm:gap-1.5 sm:px-3 sm:text-[12px]",
              "focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none",
              active
                ? "bg-r5-nav-active font-semibold text-r5-nav-active-ink"
                : "font-medium text-r5-nav-ink hover:text-r5-nav-active",
            )}
          >
            <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function UserMenu() {
  const { data: session } = useSession();
  const { signOut, pending } = useSignOut();

  if (!session) {
    return <Skeleton className="size-8 rounded-full" />;
  }

  const initials = getInitials(session.user.name);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Account menu"
          title={session.user.name || session.user.email}
          className={cn(
            "inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-r5-accent-soft text-[12px] font-semibold text-r5-accent-ink transition-colors duration-150",
            "hover:brightness-95 dark:hover:brightness-110",
            "focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none",
          )}
        >
          {initials}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="bottom"
        align="end"
        sideOffset={8}
        className="w-56"
      >
        <DropdownMenuLabel className="min-w-0">
          <span className="block truncate text-[14px] font-medium text-r5-fg">
            {session.user.name || "Your account"}
          </span>
          <span className="block truncate text-[13px] font-normal text-r5-fg-muted">
            {session.user.email}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <Settings strokeWidth={1.75} /> Account settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/settings/reading">
            <BookOpen strokeWidth={1.75} /> Reading settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/settings/devices">
            <MonitorSmartphone strokeWidth={1.75} /> Signed-in browsers
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={pending} onSelect={() => void signOut()}>
          <LogOut strokeWidth={1.75} /> {pending ? "Signing out…" : "Sign out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ShellSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="mt-3 h-4 w-64" />
      <div className="mt-10 grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="aspect-[2/3] w-full rounded-r5-md" />
        ))}
      </div>
    </div>
  );
}
