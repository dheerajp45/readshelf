"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  ChartNoAxesCombined,
  Home,
  LibraryBig,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Settings,
  Sun,
} from "lucide-react";
import { useTheme } from "next-themes";
import { ThemeToggle } from "@/components/theme-toggle";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { authClient, useSession } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/home", label: "Home", icon: Home },
  { href: "/library", label: "Library", icon: LibraryBig },
  { href: "/analytics", label: "Analytics", icon: ChartNoAxesCombined },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { data: session, isPending } = useSession();

  // The proxy only checks that a cookie exists; if the session is actually gone, go to sign-in.
  useEffect(() => {
    if (!isPending && !session) {
      router.replace(`/sign-in?next=${encodeURIComponent(pathname)}`);
    }
  }, [isPending, session, router, pathname]);

  return (
    <div className="flex min-h-dvh">
      <aside className="bg-card sticky top-0 hidden h-dvh w-[216px] shrink-0 flex-col border-r md:flex lg:w-[248px]">
        <div className="flex h-[68px] items-center border-b px-6">
          <Brand href="/home" />
        </div>
        <SidebarNav className="px-3 py-6" />
        <div className="mt-auto border-t p-3">
          <UserMenu />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <MobileBar />
        <main className="mx-auto w-full max-w-[1160px] flex-1 px-4 py-8 sm:px-8 md:py-10 lg:px-12">
          {isPending || !session ? <ShellSkeleton /> : children}
        </main>
      </div>
    </div>
  );
}

function SidebarNav({ className, onNavigate }: { className?: string; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className={cn("grid gap-0.5", className)} aria-label="Main">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex min-h-11 items-center gap-3 rounded-md px-4 text-[15px] transition-colors duration-150",
              "focus-visible:ring-ring/50 focus-visible:ring-3 focus-visible:outline-none",
              active
                ? "text-foreground font-medium"
                : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
            )}
          >
            {active ? (
              <span aria-hidden="true" className="bg-brand-accent absolute left-0 h-4 w-0.5" />
            ) : null}
            <Icon className="size-4" aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function MobileBar() {
  const [open, setOpen] = useState(false);
  return (
    <header className="bg-card sticky top-0 z-20 flex h-14 items-center justify-between border-b px-4 md:hidden">
      <Brand href="/home" />
      <div className="flex items-center gap-1">
        <ThemeToggle className="min-h-11 min-w-11" />
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="size-11" aria-label="Open menu">
              <Menu />
            </Button>
          </SheetTrigger>
          <SheetContent
            side="left"
            aria-describedby={undefined}
            className="bg-card w-[280px] overflow-y-auto p-3 pt-5 [&_[data-slot=sheet-close]]:size-11"
          >
            <SheetTitle className="px-2">
              <Brand href="/home" />
            </SheetTitle>
            <SidebarNav className="mt-6" onNavigate={() => setOpen(false)} />
            <div className="mt-auto border-t p-3">
              <UserMenu />
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </header>
  );
}

function UserMenu() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const { theme, setTheme } = useTheme();

  async function handleSignOut() {
    await authClient.signOut();
    queryClient.clear();
    router.replace("/");
  }

  if (!session) {
    return <Skeleton className="h-11 w-full" />;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Account menu"
          className="hover:bg-sidebar-accent/60 focus-visible:ring-ring/50 flex min-h-12 w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors duration-150 focus-visible:ring-3 focus-visible:outline-none"
        >
          <span className="bg-secondary flex size-8 shrink-0 items-center justify-center rounded-full font-serif text-sm">
            {session.user.name.trim().charAt(0).toUpperCase() || "?"}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm">{session.user.name}</span>
            <span className="text-muted-foreground block truncate text-[13px]">
              {session.user.email}
            </span>
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="top"
        align="start"
        className="w-56 [&_[role=menuitem]]:min-h-11 [&_[role=menuitemradio]]:min-h-11"
      >
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <Settings /> Account settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-muted-foreground">Theme</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={theme ?? "system"} onValueChange={setTheme}>
          <DropdownMenuRadioItem value="light">
            <Sun /> Light
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark">
            <Moon /> Dark
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system">
            <Monitor /> Match system
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={handleSignOut}>
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ShellSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className="[&_[data-slot=skeleton]]:animate-none">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="mt-3 h-4 w-64" />
      <div className="mt-10 grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="aspect-[2/3] w-full" />
        ))}
      </div>
    </div>
  );
}
