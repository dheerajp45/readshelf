import Link from "next/link";
import { ChevronDown, Webhook, WifiOff } from "lucide-react";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  LandingClosingSignInNote,
  LandingHeaderActions,
  LandingPrimaryCta,
} from "@/components/landing/landing-auth-actions";
import { LandingMobileMenu } from "@/components/landing/landing-mobile-menu";
import {
  AnalyticsPreviewShowcase,
  ContinueReadingShowcase,
  CrossDeviceShowcase,
  HeroReadingStage,
  NotesHighlightsShowcase,
  PrivateShelfShowcase,
} from "@/components/landing/landing-showcase";
import { buildPageMetadata, SITE_DESCRIPTION } from "@/lib/site";

export const metadata = buildPageMetadata({
  title: "Readshelf — Your books, wherever you read",
  description: SITE_DESCRIPTION,
  path: "/",
  absoluteTitle: true,
});

const NAV_LINKS = [
  { href: "#reading", label: "Reading" },
  { href: "#notes", label: "Notes" },
  { href: "#across-devices", label: "Across devices" },
  { href: "#analytics", label: "Analytics" },
] as const;

const RIBBON_CLIP = "polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)";

export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-r5-bg text-r5-fg">
      {/* Signed-out header (72px, sticky-capable, solid ground) */}
      <header className="sticky top-0 z-40 h-[72px] border-b border-r5-border bg-r5-bg">
        <div className="mx-auto grid h-full w-full max-w-[1200px] grid-cols-[1fr_auto] items-center gap-4 px-5 sm:px-8 lg:grid-cols-[1fr_auto_1fr] lg:px-10">
          <div className="justify-self-start">
            <Brand />
          </div>

          <nav aria-label="On this page" className="hidden items-center gap-1 lg:flex">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="inline-flex h-9 items-center rounded-r5-md px-3 text-[14px] font-medium text-r5-fg-muted transition-colors duration-150 hover:bg-r5-muted hover:text-r5-fg focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="hidden items-center gap-2 justify-self-end sm:flex">
            <ThemeToggle />
            <LandingHeaderActions />
          </div>

          <div className="flex items-center gap-1 justify-self-end sm:hidden">
            <ThemeToggle className="size-11" />
            <LandingMobileMenu />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1200px] flex-1 px-5 sm:px-8 lg:px-10">
        {/* Hero */}
        <section className="grid items-center gap-12 pt-10 pb-16 sm:pt-14 sm:pb-24 lg:grid-cols-[500px_1fr] lg:gap-16 lg:pt-16 lg:pb-[112px]">
          <div>
            <h1 className="text-[40px] leading-[1.06] font-semibold tracking-[-0.035em] text-r5-fg sm:text-[52px] lg:text-[56px] lg:leading-[1.05]">
              <span className="block">Your books.</span>
              <span className="block">Your place.</span>
              <span className="block font-serif font-normal tracking-[-0.025em] italic">
                Wherever you read.
              </span>
            </h1>

            <p className="mt-6 max-w-[430px] text-[17px] leading-[1.6] text-r5-fg-muted sm:text-[18px]">
              Keep your books, notes, and reading progress together. Pick up on another device when
              you&apos;re ready.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <LandingPrimaryCta />
              <Button variant="ghost" size="lg" asChild>
                <a href="#reading">
                  See how it works
                  <ChevronDown className="size-4" strokeWidth={1.75} aria-hidden="true" />
                </a>
              </Button>
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-r5-border pt-5 text-[13px] text-r5-fg-muted">
              <span>PDF and EPUB</span>
              <span aria-hidden="true">·</span>
              <span>Private by default</span>
              <span aria-hidden="true">·</span>
              <span>No ads or feeds</span>
            </div>
          </div>

          <HeroReadingStage />
        </section>

        {/* Continue reading */}
        <section
          id="reading"
          className="scroll-mt-[72px] border-t border-r5-border py-16 md:py-24 lg:py-[112px]"
        >
          <div className="grid items-center gap-12 lg:grid-cols-[380px_1fr] lg:gap-16">
            <div>
              <p className="text-[14px] font-medium text-r5-fg-muted">Continue reading</p>
              <h2 className="mt-3 text-[32px] leading-[1.12] font-semibold tracking-[-0.03em] text-r5-fg sm:text-[40px] sm:leading-[1.1]">
                Pick up where you stopped.
              </h2>
              <p className="mt-4 text-[16px] leading-[1.6] text-r5-fg-muted">
                Readshelf keeps your place in every book: the chapter, the page, how far through
                you are. Open your library and the book you were reading is waiting at the top.
              </p>
              <p className="mt-5 text-[13px] text-r5-fg-muted">
                PDF and EPUB, up to 50 MB a file and 250 MB in total.
              </p>
            </div>

            <ContinueReadingShowcase />
          </div>
        </section>

        {/* Notes and highlights */}
        <section
          id="notes"
          className="scroll-mt-[72px] border-t border-r5-border py-16 md:py-24 lg:py-[112px]"
        >
          <div className="mb-10 grid items-end gap-6 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12">
            <div>
              <p className="text-[14px] font-medium text-r5-fg-muted">Notes and highlights</p>
              <h2 className="mt-3 text-[32px] leading-[1.12] font-semibold tracking-[-0.03em] text-r5-fg sm:text-[40px] sm:leading-[1.1]">
                Your thinking stays next to the line that started it.
              </h2>
            </div>
            <p className="text-[16px] leading-[1.6] text-r5-fg-muted">
              Highlight a passage in one of four colours, add a note, bookmark a page. The notes
              panel keeps them in order, and one tap takes you back to the passage.
            </p>
          </div>

          <NotesHighlightsShowcase />
        </section>

        {/* Across devices */}
        <section
          id="across-devices"
          className="scroll-mt-[72px] border-t border-r5-border py-16 md:py-24 lg:py-[112px]"
        >
          <div className="grid items-center gap-12 lg:grid-cols-[360px_1fr] lg:gap-16">
            <div>
              <p className="text-[14px] font-medium text-r5-fg-muted">Across devices</p>
              <h2 className="mt-3 text-[32px] leading-[1.12] font-semibold tracking-[-0.03em] text-r5-fg sm:text-[40px] sm:leading-[1.1]">
                Leave off at your desk. Carry on from your phone.
              </h2>
              <p className="mt-4 text-[16px] leading-[1.6] text-r5-fg-muted">
                Your place, highlights and notes follow your account while you&apos;re online.
                Readshelf runs in the browser on your laptop, tablet or phone, so there&apos;s no
                app to install. When another device is further ahead, it asks before jumping.
              </p>
              <p className="mt-6 flex items-start gap-2.5 border-t border-r5-border pt-5 text-[13px] leading-[1.55] text-r5-fg-muted">
                <WifiOff
                  className="mt-0.5 size-4 shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>
                  Reading and saving progress need an internet connection. Readshelf doesn&apos;t
                  sync offline.
                </span>
              </p>
            </div>

            <CrossDeviceShowcase />
          </div>
        </section>

        {/* Private by default */}
        <section
          id="private"
          className="scroll-mt-[72px] border-t border-r5-border py-16 md:py-24 lg:py-[112px]"
        >
          <div className="grid items-center gap-12 lg:grid-cols-[1fr_440px] lg:gap-16">
            <div className="order-2 lg:order-1">
              <PrivateShelfShowcase />
            </div>

            <div className="order-1 lg:order-2">
              <p className="text-[14px] font-medium text-r5-fg-muted">Private library</p>
              <h2 className="mt-3 text-[32px] leading-[1.12] font-semibold tracking-[-0.03em] text-r5-fg sm:text-[40px] sm:leading-[1.1]">
                Private by default. Public only when you choose.
              </h2>

              <div className="mt-8 space-y-6">
                <div>
                  <h3 className="text-[16px] font-semibold text-r5-fg">Your uploads stay yours</h3>
                  <p className="mt-1.5 text-[14px] leading-[1.6] text-r5-fg-muted">
                    Files you upload are stored privately and open only from your account. Nobody
                    else can browse or download them.
                  </p>
                </div>
                <div>
                  <h3 className="text-[16px] font-semibold text-r5-fg">
                    A public shelf, one book at a time
                  </h3>
                  <p className="mt-1.5 text-[14px] leading-[1.6] text-r5-fg-muted">
                    It&apos;s off until you turn it on, then you pick each book that appears.
                    Visitors see the cover and your progress. Highlights and notes are never shown.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Analytics preview */}
        <section
          id="analytics"
          className="scroll-mt-[72px] border-t border-r5-border py-16 md:py-24 lg:py-[112px]"
        >
          <div className="grid items-center gap-12 lg:grid-cols-[1fr_440px] lg:gap-16">
            <div className="order-2 min-w-0 lg:order-1">
              <AnalyticsPreviewShowcase />
            </div>

            <div className="order-1 lg:order-2">
              <p className="text-[14px] font-medium text-r5-fg-muted">Analytics</p>
              <h2 className="mt-3 text-[32px] leading-[1.12] font-semibold tracking-[-0.03em] text-r5-fg sm:text-[40px] sm:leading-[1.1]">
                Check your analytics.
              </h2>
              <p className="mt-4 text-[16px] leading-[1.6] text-r5-fg-muted">
                Reading time from all your devices in one place. See the last 365 days, your
                streaks and the saved progress in each book. Days follow your timezone.
              </p>
            </div>
          </div>
        </section>

        {/* Webhooks line */}
        <section className="border-t border-r5-border py-12 lg:py-16">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-5">
            <span
              aria-hidden="true"
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-r5-muted text-r5-fg-muted"
            >
              <Webhook className="size-4" strokeWidth={1.75} />
            </span>
            <div className="shrink-0 sm:w-[260px]">
              <h2 className="text-[16px] font-semibold text-r5-fg">
                Webhooks, if you build things
              </h2>
              <p className="mt-0.5 text-[13px] text-r5-fg-muted">
                Optional. In Settings, under Integrations.
              </p>
            </div>
            <p className="text-[14px] leading-[1.6] text-r5-fg-muted">
              Send reading events, such as saved progress and new highlights or notes, to an HTTPS
              endpoint you own. Requests are signed, failed deliveries are retried, and every
              attempt shows up in a delivery log.
            </p>
          </div>
        </section>

        {/* Closing CTA */}
        <section className="border-t border-r5-border py-16 md:py-24 lg:py-[112px]">
          <div className="relative overflow-hidden rounded-[16px] border border-r5-border bg-r5-surface px-6 pt-20 pb-16 text-center sm:px-10 sm:pt-[88px] sm:pb-20">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-1/2 h-11 w-5 -translate-x-1/2 bg-r5-accent"
              style={{ clipPath: RIBBON_CLIP }}
            />
            <h2 className="mx-auto max-w-xl text-[32px] leading-[1.12] font-semibold tracking-[-0.03em] text-r5-fg sm:text-[40px] sm:leading-[1.1]">
              Ready for your{" "}
              <span className="font-serif font-normal tracking-[-0.02em] italic">
                next chapter?
              </span>
            </h2>
            <p className="mx-auto mt-4 max-w-[440px] text-[16px] leading-[1.6] text-r5-fg-muted">
              Bring your own PDFs and EPUBs. Your place, highlights and notes will be waiting in
              your library.
            </p>
            <div className="mt-8 flex justify-center">
              <LandingPrimaryCta />
            </div>
            <LandingClosingSignInNote />
          </div>
        </section>
      </main>

      <footer className="border-t border-r5-border">
        <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-4 px-5 py-7 text-[14px] sm:px-8 lg:px-10">
          <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <span className="font-semibold text-r5-fg">Readshelf</span>
            <span className="text-r5-fg-muted">A private reading library.</span>
          </p>
          <nav aria-label="Legal" className="flex items-center gap-6 text-r5-fg-muted">
            <Link
              className="inline-flex min-h-11 items-center rounded-r5-sm transition-colors duration-150 hover:text-r5-fg focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none sm:min-h-0"
              href="/terms"
            >
              Terms
            </Link>
            <Link
              className="inline-flex min-h-11 items-center rounded-r5-sm transition-colors duration-150 hover:text-r5-fg focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none sm:min-h-0"
              href="/privacy"
            >
              Privacy
            </Link>
            <Link
              className="inline-flex min-h-11 items-center rounded-r5-sm transition-colors duration-150 hover:text-r5-fg focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none sm:min-h-0"
              href="/report"
            >
              Report
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
