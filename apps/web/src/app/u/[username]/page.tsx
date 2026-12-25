import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { PublicShowcase } from "@/components/showcase/public-showcase";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";

type Props = { params: Promise<{ username: string }> };

/** Dynamic username; skip Next.js instant-nav prerender (same as library/settings). */
export const instant = false;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  return {
    title: `@${username}`,
    description: `Books @${username} chose to share from their Readshelf library.`,
    // A shelf that the owner can switch off should never accumulate search results (D095).
    robots: { index: false, follow: true },
  };
}

/** Public showcase — no auth gate (not in proxy matcher). */
export default async function PublicShowcasePage({ params }: Props) {
  const { username } = await params;
  return (
    <div className="flex min-h-dvh flex-col bg-r5-bg text-r5-fg">
      <header className="border-b border-r5-border bg-r5-surface">
        <div className="mx-auto flex h-[72px] w-full max-w-[1200px] items-center justify-between gap-2 px-4 sm:px-10">
          <Brand className="min-h-11 shrink-0" />
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeToggle className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9" />
            <Button
              variant="ghost"
              size="md"
              asChild
              className="min-h-11 px-2 text-[13px] sm:min-h-9 sm:px-3.5 sm:text-[14px]"
            >
              <Link href="/sign-in">Sign in</Link>
            </Button>
            <Button
              variant="secondary"
              size="md"
              asChild
              className="min-h-11 px-2.5 text-[13px] sm:min-h-9 sm:px-3.5 sm:text-[14px]"
            >
              <Link href="/sign-up">Start your shelf</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 pt-10 pb-20 sm:px-10">
        <PublicShowcase username={username} />
      </main>

      <footer className="mt-auto border-t border-r5-border bg-r5-surface">
        <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-3 px-4 py-5 text-[13px] text-r5-fg-muted sm:px-10">
          <span>Readshelf · A private reading library.</span>
          <nav className="flex flex-wrap items-center gap-x-5 gap-y-1" aria-label="Legal links">
            <Link
              href="/terms"
              className="inline-flex min-h-11 min-w-11 items-center rounded-r5-sm underline decoration-r5-border-strong underline-offset-4 transition-colors duration-150 hover:text-r5-fg hover:decoration-r5-fg focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none sm:min-h-9"
            >
              Terms
            </Link>
            <Link
              href="/privacy"
              className="inline-flex min-h-11 min-w-11 items-center rounded-r5-sm underline decoration-r5-border-strong underline-offset-4 transition-colors duration-150 hover:text-r5-fg hover:decoration-r5-fg focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none sm:min-h-9"
            >
              Privacy
            </Link>
            <Link
              href="/report"
              className="inline-flex min-h-11 min-w-11 items-center rounded-r5-sm underline decoration-r5-border-strong underline-offset-4 transition-colors duration-150 hover:text-r5-fg hover:decoration-r5-fg focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none sm:min-h-9"
            >
              Report content
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
