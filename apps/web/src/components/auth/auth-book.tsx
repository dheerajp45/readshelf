import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import "./auth-book.css";

/** The paper stays light; the surrounding desk follows the saved app theme. */
export function AuthBook({ children }: { children: ReactNode }) {
  return (
    <div className="bg-background text-foreground flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-[1160px] items-center justify-between gap-4 px-4 pt-6 sm:px-8">
        <Link
          href="/"
          className="text-muted-foreground hover:text-foreground focus-visible:ring-ring focus-visible:ring-offset-background inline-flex min-h-11 items-center gap-2 rounded-md text-sm transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to home
        </Link>
        <ThemeToggle showLabel />
      </header>
      <main className="flex flex-1 items-center justify-center px-4 pt-8 pb-16 sm:px-8">
        <div className={`auth-book auth-book-enter`} data-auth-book>
          <div aria-hidden="true" className={`auth-ribbon auth-ribbon-enter`} />
          <section aria-label="About Readshelf" className="auth-leftPage">
            <div className="my-auto">
              <h2 className="max-w-[10ch] font-serif text-[36px] leading-[1.16] font-normal tracking-[-0.02em] lg:text-[44px]">
                A place for every chapter.
              </h2>
              <p className="text-muted-foreground mt-6 text-base leading-[1.65]">
                Keep your books, notes, and place together. Pick up on another device when
                you&apos;re ready.
              </p>
              <ul className="mt-8 grid gap-3 text-base">
                <li>Your own library.</li>
                <li>Notes that stay with the book.</li>
                <li>Your place across devices.</li>
              </ul>
              <p className="text-muted-foreground mt-8 text-sm">
                Private by default. Yours to return to.
              </p>
            </div>
            <p aria-hidden="true" className="auth-pageNumber">
              i
            </p>
          </section>
          <section aria-label="Authentication" className="auth-rightPage">
            {children}
            <p aria-hidden="true" className="auth-pageNumber">
              ii
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
