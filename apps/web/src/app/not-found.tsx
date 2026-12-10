import Link from "next/link";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import "./not-found.css";

export default function NotFound() {
  return (
    <div className="bg-background text-foreground flex min-h-dvh flex-col">
      <header className="border-border bg-background shrink-0 border-b">
        <div className="mx-auto flex min-h-[60px] w-full max-w-[1024px] items-center justify-between gap-3 px-4 sm:px-5">
          <Brand className="min-h-11 px-1" />
          <ThemeToggle showLabel className="bg-card rounded-[6px]" />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:px-5">
        <section className="notfound-card" aria-labelledby="not-found-title">
          <div className="notfound-shelf" aria-hidden="true">
            <span className="notfound-spine notfound-spine-tall" />
            <span className="notfound-spine notfound-spine-marked">
              <span className="notfound-ribbon" />
            </span>
            <span className="notfound-missing" />
            <span className="notfound-spine notfound-spine-med" />
            <span className="notfound-spine notfound-spine-short" />
          </div>

          <p className="text-muted-foreground mb-2 font-mono text-[14px] font-medium tabular-nums">
            404
          </p>
          <h1
            id="not-found-title"
            className="font-serif text-[26px] leading-[1.24] font-medium tracking-[-0.015em] sm:text-[30px]"
          >
            This page is missing from the shelf.
          </h1>
          <p className="text-muted-foreground mt-3 max-w-[38ch] text-[16px] leading-[1.55]">
            The link may be old, or the page was moved.
          </p>

          <div className="mt-7 flex w-full flex-col items-stretch justify-center gap-2.5 sm:flex-row sm:items-center">
            <Button asChild className="min-h-11 rounded-[6px] px-4.5 text-[15px]">
              <Link href="/library">Go to your library</Link>
            </Button>
            <Button
              variant="outline"
              asChild
              className="bg-card min-h-11 rounded-[6px] px-4.5 text-[15px]"
            >
              <Link href="/">Back to home</Link>
            </Button>
          </div>
        </section>
      </main>

      <footer className="border-border shrink-0 border-t">
        <div className="text-muted-foreground mx-auto flex w-full max-w-[1024px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-4 text-[14px] sm:px-5">
          <span>Readshelf</span>
          <nav className="flex flex-wrap items-center gap-x-4 gap-y-1" aria-label="Legal links">
            <Link
              href="/terms"
              className="hover:text-foreground inline-flex min-h-11 items-center underline decoration-[var(--border)] underline-offset-[3px] transition-colors hover:decoration-current"
            >
              Terms
            </Link>
            <Link
              href="/privacy"
              className="hover:text-foreground inline-flex min-h-11 items-center underline decoration-[var(--border)] underline-offset-[3px] transition-colors hover:decoration-current"
            >
              Privacy
            </Link>
            <Link
              href="/report"
              className="hover:text-foreground inline-flex min-h-11 items-center underline decoration-[var(--border)] underline-offset-[3px] transition-colors hover:decoration-current"
            >
              Report content
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
