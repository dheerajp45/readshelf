import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { PublicShowcase } from "@/components/showcase/public-showcase";
import { ThemeToggle } from "@/components/theme-toggle";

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
    <div className="bg-background text-foreground flex min-h-dvh flex-col">
      <header className="border-border bg-background border-b">
        <div className="mx-auto flex min-h-[60px] w-full max-w-[1024px] items-center justify-between gap-3 px-4 sm:px-5">
          <Brand className="min-h-11 px-1" />
          <div className="flex items-center gap-2">
            <ThemeToggle showLabel className="bg-card rounded-[5px]" />
            <Link
              href="/sign-up"
              className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex min-h-11 items-center px-1 text-[13px] underline decoration-[var(--border)] underline-offset-[3px] transition-colors hover:decoration-current focus-visible:rounded focus-visible:ring-2 focus-visible:outline-none sm:px-2.5 sm:text-[14px]"
            >
              Create your own shelf
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1024px] flex-1 px-4 pt-9 pb-14 sm:px-5">
        <PublicShowcase username={username} />
      </main>

      <footer className="border-border mt-auto border-t">
        <div className="text-muted-foreground mx-auto flex w-full max-w-[1024px] flex-wrap items-center justify-between gap-2.5 px-4 py-5 text-[14px] sm:px-5">
          <span>Shared from Readshelf — private notes and files stay off this page.</span>
          <Link
            href="/"
            className="hover:text-foreground inline-flex min-h-11 items-center underline decoration-[var(--border)] underline-offset-[3px] transition-colors hover:decoration-current"
          >
            readshelf.app
          </Link>
        </div>
      </footer>
    </div>
  );
}
