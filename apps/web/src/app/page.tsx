import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronDown, WifiOff } from "lucide-react";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  LandingClosingSignInNote,
  LandingHeaderActions,
  LandingPrimaryCta,
} from "@/components/landing/landing-auth-actions";
import { LandingMobileMenu } from "@/components/landing/landing-mobile-menu";
import { LandingNav } from "@/components/landing/landing-nav";
import { PlayOnView } from "@/components/landing/landing-motion";
import {
  AnalyticsPreviewShowcase,
  ContinueReadingShowcase,
  CrossDeviceShowcase,
  HeroReadingStage,
  NotesHighlightsShowcase,
  PrivateShelfShowcase,
} from "@/components/landing/landing-showcase";
import "@/components/landing/landing.css";
import { buildPageMetadata, SITE_DESCRIPTION } from "@/lib/site";

export const metadata = buildPageMetadata({
  title: "Readshelf — Your books, wherever you read",
  description: SITE_DESCRIPTION,
  path: "/",
  absoluteTitle: true,
});

const RIBBON_CLIP = "polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)";

const CONTAINER = "mx-auto w-full max-w-[1200px] px-5 sm:px-8 lg:px-10";

const BAND_TONE = {
  plain: "bg-r5-bg",
  grey: "bg-r5-muted",
  blue: "bg-r5-accent-soft",
} as const;

/** One full-width colour band per topic, so each section reads as its own block (D115). */
function Band({
  id,
  tone,
  children,
}: {
  id: string;
  tone: keyof typeof BAND_TONE;
  children: ReactNode;
}) {
  return (
    <section id={id} className={`scroll-mt-[72px] overflow-x-clip ${BAND_TONE[tone]}`}>
      <div className={`${CONTAINER} py-16 md:py-24 lg:py-[112px]`}>{children}</div>
    </section>
  );
}

export default function LandingPage() {
  return (
    <div className="landing bg-r5-bg text-r5-fg flex min-h-dvh flex-col">
      {/* Signed-out header (72px, sticky-capable, solid ground) */}
      <header className="border-r5-border bg-r5-bg sticky top-0 z-40 h-[72px] border-b">
        <div className="mx-auto grid h-full w-full max-w-[1200px] grid-cols-[1fr_auto] items-center gap-4 px-5 sm:px-8 lg:grid-cols-[1fr_auto_1fr] lg:px-10">
          <div className="justify-self-start">
            <Brand className="min-h-11" />
          </div>

          <LandingNav />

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

      <main className="flex-1">
        {/* Hero */}
        <section
          className={`${CONTAINER} grid items-center gap-12 overflow-x-clip pt-10 pb-16 sm:pt-14 sm:pb-24 lg:grid-cols-[400px_1fr] lg:gap-10 lg:pt-16 lg:pb-[112px] xl:grid-cols-[460px_1fr] xl:gap-11`}
        >
          <div>
            <h1 className="text-r5-fg text-[40px] leading-[1.06] font-semibold tracking-[-0.035em] sm:text-[52px] lg:text-[46px] lg:leading-[1.05] xl:text-[53px]">
              <span className="block">Your books.</span>
              <span className="block">Your place.</span>
              <span className="block font-serif font-normal tracking-[-0.025em] italic">
                Wherever you read.
              </span>
            </h1>

            <p className="text-r5-fg-muted mt-6 max-w-[430px] text-[17px] leading-[1.6] sm:text-[18px]">
              Keep your books, notes, and reading progress together. Pick up on another device when
              you&apos;re ready.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <LandingPrimaryCta />
              <Button variant="ghost" size="lg" asChild>
                <a href="#reading" className="lm-nudge">
                  See how it works
                  <ChevronDown className="size-4" strokeWidth={1.75} aria-hidden="true" />
                </a>
              </Button>
            </div>

            <div className="border-r5-border text-r5-fg-muted mt-10 flex flex-wrap items-center gap-x-3 gap-y-2 border-t pt-5 text-[13px]">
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
        <Band id="reading" tone="grey">
          <div className="grid items-center gap-12 lg:grid-cols-[380px_1fr] lg:gap-16">
            <div>
              <p className="text-r5-fg-muted text-[14px] font-medium">Continue reading</p>
              <h2 className="text-r5-fg mt-3 text-[32px] leading-[1.12] font-semibold tracking-[-0.03em] sm:text-[40px] sm:leading-[1.1]">
                Pick up where you stopped.
              </h2>
              <p className="text-r5-fg-muted mt-4 text-[16px] leading-[1.6]">
                Readshelf keeps your place in every book: the chapter, the page, how far through you
                are. Open your library and the book you were reading is waiting at the top.
              </p>
              <p className="text-r5-fg-muted mt-5 text-[13px]">
                PDF and EPUB, up to 50 MB a file and 250 MB in total.
              </p>
            </div>

            <ContinueReadingShowcase />
          </div>
        </Band>

        {/* Notes and highlights */}
        <Band id="notes" tone="plain">
          <div className="mb-10 grid items-end gap-6 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12">
            <div>
              <p className="text-r5-fg-muted text-[14px] font-medium">Notes and highlights</p>
              <h2 className="text-r5-fg mt-3 text-[32px] leading-[1.12] font-semibold tracking-[-0.03em] sm:text-[40px] sm:leading-[1.1]">
                Your thinking stays next to the line that started it.
              </h2>
            </div>
            <p className="text-r5-fg-muted text-[16px] leading-[1.6]">
              Highlight a passage in one of four colours, add a note, bookmark a page. The notes
              panel keeps them in order, and one tap takes you back to the passage.
            </p>
          </div>

          <NotesHighlightsShowcase />
        </Band>

        {/* Across devices */}
        <Band id="across-devices" tone="blue">
          <div className="grid items-center gap-12 lg:grid-cols-[360px_1fr] lg:gap-16">
            <div>
              <p className="text-r5-fg-muted text-[14px] font-medium">Across devices</p>
              <h2 className="text-r5-fg mt-3 text-[32px] leading-[1.12] font-semibold tracking-[-0.03em] sm:text-[40px] sm:leading-[1.1]">
                Leave off at your desk. Carry on from your phone.
              </h2>
              <p className="text-r5-fg-muted mt-4 text-[16px] leading-[1.6]">
                Your place, highlights and notes follow your account while you&apos;re online.
                Readshelf runs in the browser on your laptop, tablet or phone, so there&apos;s no
                app to install. When another device is further ahead, it asks before jumping.
              </p>
              <p className="border-r5-border text-r5-fg-muted mt-6 flex items-start gap-2.5 border-t pt-5 text-[13px] leading-[1.55]">
                <WifiOff className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  Reading and saving progress need an internet connection. Readshelf doesn&apos;t
                  sync offline.
                </span>
              </p>
            </div>

            <CrossDeviceShowcase />
          </div>
        </Band>

        {/* Private by default */}
        <Band id="private" tone="plain">
          <div className="grid items-center gap-12 lg:grid-cols-[1fr_440px] lg:gap-16">
            <div className="order-2 min-w-0 lg:order-1">
              <PrivateShelfShowcase />
            </div>

            <div className="order-1 lg:order-2">
              <p className="text-r5-fg-muted text-[14px] font-medium">Private library</p>
              <h2 className="text-r5-fg mt-3 text-[32px] leading-[1.12] font-semibold tracking-[-0.03em] sm:text-[40px] sm:leading-[1.1]">
                Private by default. Public only when you choose.
              </h2>

              <div className="mt-8 space-y-6">
                <div>
                  <h3 className="text-r5-fg text-[16px] font-semibold">Your uploads stay yours</h3>
                  <p className="text-r5-fg-muted mt-1.5 text-[14px] leading-[1.6]">
                    Files you upload are stored privately and open only from your account. Nobody
                    else can browse or download them.
                  </p>
                </div>
                <div>
                  <h3 className="text-r5-fg text-[16px] font-semibold">
                    A public shelf, one book at a time
                  </h3>
                  <p className="text-r5-fg-muted mt-1.5 text-[14px] leading-[1.6]">
                    It&apos;s off until you turn it on, then you pick each book that appears.
                    Visitors see the title and your progress. Highlights and notes are never shown.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </Band>

        {/* Analytics preview */}
        <Band id="analytics" tone="grey">
          <div className="mb-10 grid items-end gap-6 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12">
            <div>
              <p className="text-r5-fg-muted text-[14px] font-medium">Analytics</p>
              <h2 className="text-r5-fg mt-3 text-[32px] leading-[1.12] font-semibold tracking-[-0.03em] sm:text-[40px] sm:leading-[1.1]">
                Check your analytics.
              </h2>
            </div>
            <p className="text-r5-fg-muted text-[16px] leading-[1.6]">
              Reading time from all your devices in one place. See the last 365 days, your streaks
              and the saved progress in each book. Days follow your timezone.
            </p>
          </div>

          <AnalyticsPreviewShowcase />
        </Band>

        {/* Closing CTA */}
        <section className="bg-(--landing-close) text-(--landing-on-close)">
          <PlayOnView className="relative overflow-hidden">
            <span
              aria-hidden="true"
              className="lm-drop pointer-events-none absolute top-0 left-1/2 h-16 w-7 -translate-x-1/2 bg-(--landing-on-close)"
              style={{ clipPath: RIBBON_CLIP }}
            />
            <div className={`${CONTAINER} pt-28 pb-20 text-center lg:pt-36 lg:pb-28`}>
              <h2 className="mx-auto max-w-xl text-[36px] leading-[1.1] font-semibold tracking-[-0.03em] sm:text-[48px]">
                Ready for your{" "}
                <span className="font-serif font-normal tracking-[-0.02em] whitespace-nowrap italic">
                  next chapter?
                </span>
              </h2>
              <p className="mx-auto mt-4 max-w-[440px] text-[16px] leading-[1.6]">
                Bring your own PDFs and EPUBs. Your place, highlights and notes will be waiting in
                your library.
              </p>
              <div className="mt-8 flex justify-center">
                <LandingPrimaryCta variant="outline" />
              </div>
              <LandingClosingSignInNote />
            </div>
          </PlayOnView>
        </section>
      </main>

      <footer className="border-r5-border border-t">
        <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-4 px-5 py-7 text-[14px] sm:px-8 lg:px-10">
          <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <span className="text-r5-fg font-semibold">Readshelf</span>
            <span className="text-r5-fg-muted">A private reading library.</span>
          </p>
          <nav aria-label="Legal" className="text-r5-fg-muted flex items-center gap-6">
            <Link
              className="rounded-r5-sm hover:text-r5-fg inline-flex min-h-11 min-w-11 items-center transition-colors duration-150 focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none sm:min-h-0"
              href="/terms"
            >
              Terms
            </Link>
            <Link
              className="rounded-r5-sm hover:text-r5-fg inline-flex min-h-11 min-w-11 items-center transition-colors duration-150 focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none sm:min-h-0"
              href="/privacy"
            >
              Privacy
            </Link>
            <Link
              className="rounded-r5-sm hover:text-r5-fg inline-flex min-h-11 min-w-11 items-center transition-colors duration-150 focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none sm:min-h-0"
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
