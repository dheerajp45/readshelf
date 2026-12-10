import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  CrossDeviceShowcase,
  HeroReadingStage,
  PrivateShelfShowcase,
  StudyWorkspaceShowcase,
} from "@/components/landing/landing-showcase";

export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      {/* Top navigation */}
      <header className="mx-auto flex w-full max-w-[1160px] items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <Brand />
        <nav
          aria-label="On this page"
          className="hidden items-center gap-1 rounded-full border border-border bg-card/70 p-1 text-[14px] text-muted-foreground md:flex"
        >
          <a
            href="#reading"
            className="rounded-full px-3.5 py-1.5 transition-colors hover:bg-muted hover:text-foreground"
          >
            Reading
          </a>
          <a
            href="#across-devices"
            className="rounded-full px-3.5 py-1.5 transition-colors hover:bg-muted hover:text-foreground"
          >
            Across devices
          </a>
          <a
            href="#shelf"
            className="rounded-full px-3.5 py-1.5 transition-colors hover:bg-muted hover:text-foreground"
          >
            Private shelf
          </a>
        </nav>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <ThemeToggle />
          <Link
            href="/sign-in"
            className="inline-flex h-10 items-center rounded-full px-3.5 text-[14px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:px-4"
          >
            Sign in
          </Link>
          <Link
            href="/sign-up"
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-[14px] font-medium text-primary-foreground transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span>Start your shelf</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1160px] flex-1 px-5 sm:px-8">
        {/* Hero */}
        <section className="grid items-center gap-14 pt-10 pb-24 lg:grid-cols-[0.95fr_1.05fr] lg:gap-16 lg:pt-14 lg:pb-28">
          <div className="max-w-[500px]">
            <h1 className="text-[44px] leading-[1.04] font-medium tracking-[-0.03em] text-balance sm:text-[56px] lg:text-[62px]">
              Your books. Your place.{" "}
              <span className="font-serif font-normal italic">Wherever you read.</span>
            </h1>
            <p className="mt-6 max-w-[440px] text-[17px] leading-[1.6] text-muted-foreground sm:text-[18px]">
              Keep your books, notes, and reading progress together. Pick up on another device when
              you&apos;re ready.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-4">
              <Link
                href="/sign-up"
                className="inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 text-[15px] font-medium text-primary-foreground transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span>Start your shelf</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
              <a
                href="#reading"
                className="inline-flex h-12 items-center gap-1.5 rounded-full px-4 text-[15px] font-medium text-foreground underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                See how it works
              </a>
            </div>
            <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border pt-5 text-[13px] text-muted-foreground">
              <span>Private by default</span>
              <span>No ads or feeds</span>
              <span>Synced online across devices</span>
            </div>
          </div>

          <HeroReadingStage />
        </section>

        {/* Section 2: Reading & Study Workspace */}
        <section id="reading" className="scroll-mt-8 py-20 lg:py-24">
          <div className="mb-10 grid items-end gap-6 lg:grid-cols-[1.1fr_0.9fr]">
            <div>
              <p className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[0.06em] text-muted-foreground uppercase">
                <span className="size-1.5 rounded-full bg-brand-accent" aria-hidden="true" />
                Reading &amp; study workspace
              </p>
              <h2 className="mt-3 font-serif text-[34px] leading-[1.12] font-normal tracking-[-0.02em] sm:text-[42px]">
                Calm reading meets close study.
              </h2>
            </div>
            <p className="text-[16px] leading-[1.6] text-muted-foreground">
              Immerse yourself in distraction-free pages, then open your docked study inspector on
              desktop to collect highlights, write margin notes, and jump back to key passages
              without losing the panel.
            </p>
          </div>
          <StudyWorkspaceShowcase />
        </section>

        {/* Section 3: Cross-device continuity */}
        <section id="across-devices" className="scroll-mt-8 py-20 lg:py-24">
          <CrossDeviceShowcase />
        </section>

        {/* Section 4: Private shelf */}
        <section id="shelf" className="scroll-mt-8 py-20 lg:py-24">
          <div className="mb-10 grid items-end gap-6 lg:grid-cols-[1.1fr_0.9fr]">
            <div>
              <p className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[0.06em] text-muted-foreground uppercase">
                <span className="size-1.5 rounded-full bg-brand-accent" aria-hidden="true" />
                Private by default
              </p>
              <h2 className="mt-3 font-serif text-[34px] leading-[1.12] font-normal tracking-[-0.02em] sm:text-[42px]">
                Your private shelf, kept quiet.
              </h2>
            </div>
            <p className="text-[16px] leading-[1.6] text-muted-foreground">
              No public feeds or algorithmic noise. Your uploads and notes stay private to your
              account — and if you ever want to share a reading list, you opt in book by book.
            </p>
          </div>
          <PrivateShelfShowcase />
        </section>

        {/* Final dark CTA banner */}
        <section className="py-16 lg:py-20">
          <div className="relative overflow-hidden rounded-[20px] bg-[#0d0d0d] px-6 py-16 text-center text-[#eff0f3] shadow-[0_24px_60px_-16px_rgba(13,13,13,0.35)] sm:px-12 sm:py-20 dark:border dark:border-white/10">
            <div aria-hidden="true" className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2">
              <svg viewBox="0 0 24 40" width="24" height="40" fill="none" className="block">
                <path d="M0 0H24V40L12 31L0 40V0Z" fill="#F0944F" />
              </svg>
            </div>
            <h2 className="mx-auto mt-4 max-w-lg font-serif text-[36px] leading-[1.1] font-normal tracking-[-0.02em] sm:text-[48px]">
              Ready for your next chapter?
            </h2>
            <p className="mx-auto mt-4 max-w-md text-[16px] leading-[1.6] text-[#a6aab3]">
              Bring your own books. Keep every highlight and margin note private, organized, and
              ready on any screen.
            </p>
            <div className="mt-8 flex justify-center">
              <Link
                href="/sign-up"
                className="inline-flex h-12 items-center gap-2 rounded-full bg-[#eff0f3] px-6 text-[15px] font-medium text-[#0d0d0d] transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-[#f0944f] focus-visible:outline-none"
              >
                <span>Start your shelf</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex w-full max-w-[1160px] flex-wrap items-center justify-between gap-4 px-5 py-6 text-[14px] text-muted-foreground sm:px-8">
          <p>Readshelf — a private reading library.</p>
          <nav aria-label="Legal" className="flex gap-6">
            <Link className="transition-colors hover:text-foreground" href="/terms">
              Terms
            </Link>
            <Link className="transition-colors hover:text-foreground" href="/privacy">
              Privacy
            </Link>
            <Link className="transition-colors hover:text-foreground" href="/report">
              Report
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
