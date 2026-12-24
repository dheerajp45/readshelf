import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import "./auth-book.css";

/** Round 5 auth book spread on desktop, single page on mobile; follows active theme tokens. */
export function AuthBook({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-r5-bg text-r5-fg">
      <header className="mx-auto flex h-[72px] w-full max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-8">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2 rounded-r5-md px-2 text-[14px] font-medium text-r5-fg-muted transition-colors duration-150 hover:bg-r5-muted hover:text-r5-fg focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none"
        >
          <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
          Back to home
        </Link>
        <ThemeToggle showLabel className="min-h-11 md:min-h-9" />
      </header>

      <main className="flex flex-1 items-center justify-center px-5 pt-6 pb-16 sm:px-8 sm:pt-9 sm:pb-20">
        <div className="auth-book-shell auth-book-enter">
          <div aria-hidden="true" className="auth-book-backdrop">
            <div className="auth-book-board" />
            <div className="auth-book-edge auth-book-edge-2" />
            <div className="auth-book-edge auth-book-edge-1" />
          </div>

          <div className="auth-book" data-auth-book>
            <div aria-hidden="true" className="auth-book-gutter" />
            <div aria-hidden="true" className="auth-book-spine" />
            <div aria-hidden="true" className="auth-ribbon auth-ribbon-enter" />

            <section aria-label="About Readshelf" className="auth-leftPage">
              <div className="my-auto">
                <h2 className="font-serif text-[36px] leading-[1.14] font-normal tracking-[-0.02em] text-r5-fg lg:text-[44px]">
                  A place for
                  <br />
                  every chapter.
                </h2>
                <p className="mt-6 max-w-[34ch] text-[16px] leading-[1.65] text-r5-fg-muted">
                  Keep your books, notes, and place together. Pick up on another device when
                  you&apos;re ready.
                </p>
                <div aria-hidden="true" className="my-7 h-px w-10 bg-r5-border" />
                <ul className="grid gap-3 text-[16px] leading-[1.5] text-r5-fg">
                  <li>Your own library.</li>
                  <li>Notes that stay with the book.</li>
                  <li>Your place across devices.</li>
                </ul>
                <p className="mt-8 text-[13px] text-r5-fg-muted">
                  Private by default. Yours to return to.
                </p>
              </div>
              <p aria-hidden="true" className="auth-folio-desktop">
                i
              </p>
            </section>

            <section aria-label="Authentication" className="auth-rightPage">
              {children}
              <p aria-hidden="true" className="auth-folio-desktop">
                ii
              </p>
              <p aria-hidden="true" className="auth-folio-mobile">
                i
              </p>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
