"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useSession } from "@/lib/auth-client";
import { MARKETING_PAGES } from "@/components/marketing/marketing-pages";

const NAV_ITEMS = [
  { href: "#reading", label: "Reading" },
  { href: "#notes", label: "Notes" },
  { href: "#across-devices", label: "Across devices" },
  { href: "#analytics", label: "Analytics" },
] as const;

/** Phone menu for signed-out pages. `sections` adds the landing page's on-page links. */
export function LandingMobileMenu({ sections = true }: { sections?: boolean }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const { data: session } = useSession();
  const signedIn = Boolean(session?.user);
  const pendingSection = useRef<string | null>(null);

  /**
   * Runs once the sheet has closed and released the scroll lock. Returning focus to the
   * header trigger would pull the page back, so a chosen section takes focus instead.
   * Dismissing the sheet keeps the default return to the trigger.
   */
  function handleCloseAutoFocus(event: Event) {
    const id = pendingSection.current;
    pendingSection.current = null;
    const section = id ? document.getElementById(id) : null;
    if (!section) {
      return;
    }
    event.preventDefault();
    window.history.pushState(null, "", `#${id}`);
    section.setAttribute("tabindex", "-1");
    section.focus({ preventScroll: true });
    section.scrollIntoView();
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          aria-label="Open navigation menu"
          className="text-r5-fg-muted hover:text-r5-fg"
        >
          <Menu className="size-5" strokeWidth={1.75} aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        aria-describedby={undefined}
        onCloseAutoFocus={handleCloseAutoFocus}
      >
        <SheetHeader className="px-5 pt-2 pr-16 pb-1">
          <SheetTitle>Navigate</SheetTitle>
        </SheetHeader>
        <SheetClose asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            aria-label="Close"
            className="absolute top-3 right-3"
          >
            <X strokeWidth={1.75} aria-hidden="true" />
          </Button>
        </SheetClose>
        {sections && (
          <nav aria-label="On this page" className="grid gap-1 px-3 py-1">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={(event) => {
                  event.preventDefault();
                  pendingSection.current = item.href.slice(1);
                  setOpen(false);
                }}
                className="rounded-r5-md text-r5-fg hover:bg-r5-muted flex min-h-11 items-center px-3 text-[16px] font-medium transition-colors duration-150 focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none"
              >
                {item.label}
              </a>
            ))}
          </nav>
        )}
        <nav
          aria-label="Readshelf pages"
          className={`grid gap-1 px-3 py-1 ${sections ? "border-r5-border mt-1 border-t pt-2" : ""}`}
        >
          {MARKETING_PAGES.map((page) => (
            <Link
              key={page.href}
              href={page.href}
              aria-current={pathname === page.href ? "page" : undefined}
              onClick={() => setOpen(false)}
              className="rounded-r5-md text-r5-fg hover:bg-r5-muted aria-[current]:bg-r5-accent-soft aria-[current]:text-r5-accent-ink flex min-h-11 items-center px-3 text-[16px] font-medium transition-colors duration-150 focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none"
            >
              {page.label}
            </Link>
          ))}
        </nav>
        <div className="border-r5-border mt-2 grid gap-2.5 border-t px-5 pt-4 pb-2">
          {signedIn ? (
            <Button variant="primary" size="lg" className="w-full" asChild>
              <Link href="/library" onClick={() => setOpen(false)}>
                Go to library
              </Link>
            </Button>
          ) : (
            <>
              <Button variant="outline" size="lg" className="w-full" asChild>
                <Link href="/sign-in" onClick={() => setOpen(false)}>
                  Sign in
                </Link>
              </Button>
              <Button variant="primary" size="lg" className="w-full" asChild>
                <Link href="/sign-up" onClick={() => setOpen(false)}>
                  Start your shelf
                </Link>
              </Button>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
