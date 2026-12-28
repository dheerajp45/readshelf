import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, LibraryBig } from "lucide-react";
import { BookStage } from "@/components/open-book/open-book";
import { ThemeToggle } from "@/components/theme-toggle";
import "./auth-book.css";

/** Round 5 auth book spread on desktop, single page on mobile; follows active theme tokens. */
export function AuthBook({ children }: { children: ReactNode }) {
  return (
    <div className="bg-r5-bg text-r5-fg relative flex min-h-dvh flex-col">
      <header className="roomy:static roomy:h-[72px] roomy:max-w-[1200px] roomy:px-8 mx-auto flex h-14 w-full max-w-[1200px] shrink-0 items-center justify-between gap-4 px-4 sm:px-8 xl:absolute xl:inset-x-0 xl:max-w-none xl:px-4">
        <Link
          href="/"
          className="rounded-r5-md text-r5-fg-muted hover:bg-r5-muted hover:text-r5-fg inline-flex min-h-11 items-center gap-2 px-2 text-[14px] font-medium transition-colors duration-150 focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none"
        >
          <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
          <span className="whitespace-nowrap">
            Back<span className="max-[379px]:sr-only"> to home</span>
          </span>
        </Link>
        <AuthBrand className="md:hidden" />
        <ThemeToggle showLabel className="min-h-11 md:min-h-9" />
      </header>

      <main className="roomy:pt-9 roomy:pb-20 flex flex-1 items-center justify-center overflow-x-clip px-5 pt-5 pb-12 sm:px-8 md:pt-7 md:max-xl:pt-2">
        <div className="auth-book-shell open-book ob-spread-md auth-book-enter">
          <BookStage ribbonClassName="auth-ribbon-enter" />

          <div className="auth-book" data-auth-book>
            <section aria-label="About Readshelf" className="auth-leftPage">
              <AuthBrand />
              <div className="my-auto">
                <h2 className="text-r5-fg roomy:lg:text-[44px] font-serif text-[36px] leading-[1.14] font-normal tracking-[-0.02em]">
                  A place for
                  <br />
                  every chapter.
                </h2>
                <p className="text-r5-fg-muted roomy:mt-6 mt-4 max-w-[34ch] text-[16px] leading-[1.65]">
                  Keep your books, notes, and place together. Pick up on another device when
                  you&apos;re ready.
                </p>
                <div aria-hidden="true" className="bg-r5-border roomy:my-7 my-5 h-px w-10" />
                <ul className="text-r5-fg roomy:gap-3 roomy:text-[16px] grid gap-2 text-[15px] leading-[1.5]">
                  <li>Your own library.</li>
                  <li>Notes that stay with the book.</li>
                  <li>Your place across devices.</li>
                </ul>
                <p className="text-r5-fg-muted roomy:mt-8 mt-5 text-[13px]">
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
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}

function AuthBrand({ className = "" }: { className?: string }) {
  return (
    <p
      className={`flex items-center gap-2 text-[15px] font-semibold tracking-[-0.01em] md:gap-2.5 ${className}`}
    >
      <span
        aria-hidden="true"
        className="rounded-r5-sm bg-r5-accent text-r5-on-accent inline-flex size-6 items-center justify-center"
      >
        <LibraryBig className="size-3.5" strokeWidth={1.75} />
      </span>
      Readshelf
    </p>
  );
}
