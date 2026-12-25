import Link from "next/link";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import "./not-found.css";

export default function NotFound() {
  return (
    <div className="bg-r5-bg text-r5-fg flex min-h-dvh flex-col">
      <header className="border-r5-border bg-r5-bg shrink-0 border-b">
        <div className="mx-auto flex min-h-[60px] w-full max-w-[1024px] items-center justify-between gap-3 px-4 sm:px-5">
          <Brand className="min-h-11 px-1" />
          <ThemeToggle showLabel className="min-h-11 sm:min-h-9" />
        </div>
      </header>

      <main className="flex flex-1 items-start justify-center px-4 pt-16 pb-12 sm:px-5">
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

          <p className="text-r5-fg-muted mt-10 mb-2 font-mono text-[13px] font-medium tabular-nums">
            404
          </p>
          <h1
            id="not-found-title"
            className="text-r5-fg font-serif text-[32px] leading-[1.2] font-normal tracking-[-0.02em] sm:text-[40px]"
          >
            This page is missing from the shelf.
          </h1>
          <p className="text-r5-fg-muted mt-3 max-w-[38ch] text-[16px] leading-[1.55]">
            The link may be old, or the page was moved.
          </p>

          <div className="mt-8 flex w-full flex-col items-stretch justify-center gap-2 sm:w-auto sm:flex-row sm:items-center">
            <Button asChild size="lg">
              <Link href="/library">Go to your library</Link>
            </Button>
            <Button variant="outline" asChild size="lg">
              <Link href="/">Back to home</Link>
            </Button>
          </div>
        </section>
      </main>

      <footer className="border-r5-border shrink-0 border-t">
        <div className="text-r5-fg-muted mx-auto flex w-full max-w-[1024px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-4 text-[14px] sm:px-5">
          <span>Readshelf</span>
          <nav className="flex flex-wrap items-center gap-x-4 gap-y-1" aria-label="Legal links">
            <Link
              href="/terms"
              className="hover:text-r5-fg inline-flex min-h-11 min-w-11 items-center underline rounded-r5-sm decoration-[var(--color-r5-border-strong)] underline-offset-[3px] transition-colors hover:decoration-current focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none"
            >
              Terms
            </Link>
            <Link
              href="/privacy"
              className="hover:text-r5-fg inline-flex min-h-11 min-w-11 items-center underline rounded-r5-sm decoration-[var(--color-r5-border-strong)] underline-offset-[3px] transition-colors hover:decoration-current focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none"
            >
              Privacy
            </Link>
            <Link
              href="/report"
              className="hover:text-r5-fg inline-flex min-h-11 min-w-11 items-center underline rounded-r5-sm decoration-[var(--color-r5-border-strong)] underline-offset-[3px] transition-colors hover:decoration-current focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none"
            >
              Report content
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
