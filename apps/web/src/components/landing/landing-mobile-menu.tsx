"use client";

import { useRef, useState } from "react";
import Link from "next/link";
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

const NAV_ITEMS = [
  { href: "#reading", label: "Reading" },
  { href: "#notes", label: "Notes" },
  { href: "#across-devices", label: "Across devices" },
  { href: "#analytics", label: "Analytics" },
] as const;

export function LandingMobileMenu() {
  const [open, setOpen] = useState(false);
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
              className="flex min-h-11 items-center rounded-r5-md px-3 text-[16px] font-medium text-r5-fg transition-colors duration-150 hover:bg-r5-muted focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none"
            >
              {item.label}
            </a>
          ))}
        </nav>
        <div className="mt-2 grid gap-2.5 border-t border-r5-border px-5 pt-4 pb-2">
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
