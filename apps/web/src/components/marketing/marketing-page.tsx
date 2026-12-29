import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { LandingPrimaryCta } from "@/components/landing/landing-auth-actions";
import { PlayOnView } from "@/components/landing/landing-motion";
import { Button } from "@/components/ui/button";
import { JsonLd, MarketingFooter, MarketingHeader } from "./marketing-shell";
import "@/components/landing/landing.css";

export const CONTAINER = "mx-auto w-full max-w-[1200px] px-5 sm:px-8 lg:px-10";

const BAND_TONE = {
  plain: "bg-r5-bg",
  grey: "bg-r5-muted",
  blue: "bg-r5-accent-soft",
} as const;

const RIBBON_CLIP = "polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)";

/** A signed-out content page: shared header and footer, structured data, landing motion. */
export function MarketingPage({
  jsonLd,
  children,
}: {
  jsonLd: Record<string, unknown>;
  children: ReactNode;
}) {
  return (
    <div className="landing bg-r5-bg text-r5-fg flex min-h-dvh flex-col">
      <JsonLd data={jsonLd} />
      <MarketingHeader />
      <main className="flex-1">{children}</main>
      <MarketingFooter />
    </div>
  );
}

/** Page opening: what it is, one primary action, one quiet link, and a product picture. */
export function MarketingHero({
  eyebrow,
  title,
  lede,
  facts,
  secondary,
  visual,
}: {
  eyebrow: string;
  title: ReactNode;
  lede: ReactNode;
  facts: ReadonlyArray<string>;
  secondary?: { href: string; label: string };
  visual: ReactNode;
}) {
  return (
    <section
      className={`${CONTAINER} grid items-center gap-12 overflow-x-clip pt-10 pb-16 sm:pt-14 sm:pb-24 lg:grid-cols-[420px_1fr] lg:gap-10 lg:pt-16 lg:pb-[112px] xl:grid-cols-[460px_1fr] xl:gap-11`}
    >
      <div>
        <p className="text-r5-fg-muted text-[14px] font-medium">{eyebrow}</p>
        <h1 className="text-r5-fg mt-3 text-[38px] leading-[1.08] font-semibold tracking-[-0.035em] sm:text-[48px] lg:text-[44px] xl:text-[50px]">
          {title}
        </h1>
        <p className="text-r5-fg-muted mt-6 max-w-[440px] text-[17px] leading-[1.6] sm:text-[18px]">
          {lede}
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <LandingPrimaryCta />
          {secondary ? (
            <Button variant="ghost" size="lg" asChild>
              <Link href={secondary.href}>
                {secondary.label}
                <ArrowRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </Button>
          ) : null}
        </div>
        <ul className="border-r5-border text-r5-fg-muted mt-10 flex flex-wrap items-center gap-x-3 gap-y-2 border-t pt-5 text-[13px]">
          {facts.map((fact, index) => (
            <li key={fact} className="flex items-center gap-3">
              {index > 0 ? <span aria-hidden="true">·</span> : null}
              {fact}
            </li>
          ))}
        </ul>
      </div>
      <div className="min-w-0">{visual}</div>
    </section>
  );
}

/** One full-width colour band per topic (D115). */
export function Band({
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

/** Section heading block: small label, H2 and a short paragraph. */
export function SectionIntro({
  label,
  title,
  children,
}: {
  label: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div>
      <p className="text-r5-fg-muted text-[14px] font-medium">{label}</p>
      <h2 className="text-r5-fg mt-3 text-[30px] leading-[1.12] font-semibold tracking-[-0.03em] sm:text-[38px] sm:leading-[1.1]">
        {title}
      </h2>
      {children ? (
        <div className="text-r5-fg-muted mt-4 text-[16px] leading-[1.6]">{children}</div>
      ) : null}
    </div>
  );
}

export type FeatureItem = { title: string; body: ReactNode };

/** Facts as a list with hairlines, not a card grid. */
export function FeatureList({ items }: { items: ReadonlyArray<FeatureItem> }) {
  return (
    <dl className="divide-r5-border border-r5-border mt-8 divide-y border-y">
      {items.map((item) => (
        <div key={item.title} className="grid gap-1.5 py-4 sm:grid-cols-[150px_1fr] sm:gap-5">
          <dt className="text-r5-fg text-[15px] font-semibold">{item.title}</dt>
          <dd className="text-r5-fg-muted text-[15px] leading-[1.6]">{item.body}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Text on one side, a product picture on the other. */
export function SplitSection({
  intro,
  visual,
  flip = false,
}: {
  intro: ReactNode;
  visual: ReactNode;
  flip?: boolean;
}) {
  return (
    <div
      className={`grid items-center gap-12 lg:gap-16 ${flip ? "lg:grid-cols-[1fr_440px]" : "lg:grid-cols-[440px_1fr]"}`}
    >
      <div className={flip ? "lg:order-2" : undefined}>{intro}</div>
      <div className={`min-w-0 ${flip ? "lg:order-1" : ""}`}>{visual}</div>
    </div>
  );
}

/** Text across the top, then a wide product picture below (for pictures that need the room). */
export function StackedSection({
  intro,
  aside,
  visual,
}: {
  intro: ReactNode;
  aside?: ReactNode;
  visual: ReactNode;
}) {
  return (
    <div>
      <div className="mb-10 grid items-start gap-6 lg:grid-cols-[1fr_1fr] lg:gap-16">
        <div>{intro}</div>
        {aside ? <div>{aside}</div> : null}
      </div>
      {visual}
    </div>
  );
}

export type FaqItem = { question: string; answer: string };

/** Plain questions and answers; the same list feeds the FAQPage structured data. */
export function Faq({ items }: { items: ReadonlyArray<FaqItem> }) {
  return (
    <div className="grid gap-10 lg:grid-cols-[360px_1fr] lg:gap-16">
      <SectionIntro label="Questions" title="Before you start" />
      <div className="divide-r5-border border-r5-border divide-y border-y">
        {items.map((item) => (
          <details key={item.question} className="group">
            <summary className="text-r5-fg rounded-r5-sm flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-[16px] font-medium focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none [&::-webkit-details-marker]:hidden">
              {item.question}
              <span
                aria-hidden="true"
                className="text-r5-fg-muted font-mono text-[18px] transition-transform duration-150 group-open:rotate-45"
              >
                +
              </span>
            </summary>
            <p className="text-r5-fg-muted max-w-[62ch] pb-5 text-[15px] leading-[1.65]">
              {item.answer}
            </p>
          </details>
        ))}
      </div>
    </div>
  );
}

/** Closing call to action on the dark band, with the ribbon (same as the landing page). */
export function ClosingCta({ title, body }: { title: ReactNode; body: string }) {
  return (
    <section className="bg-(--landing-close) text-(--landing-on-close)">
      <PlayOnView className="relative overflow-hidden">
        <span
          aria-hidden="true"
          className="lm-drop pointer-events-none absolute top-0 left-1/2 h-16 w-7 -translate-x-1/2 bg-(--landing-on-close)"
          style={{ clipPath: RIBBON_CLIP }}
        />
        <div className={`${CONTAINER} pt-28 pb-20 text-center lg:pt-36 lg:pb-28`}>
          <h2 className="mx-auto max-w-xl text-[34px] leading-[1.1] font-semibold tracking-[-0.03em] sm:text-[44px]">
            {title}
          </h2>
          <p className="mx-auto mt-4 max-w-[460px] text-[16px] leading-[1.6]">{body}</p>
          <div className="mt-8 flex justify-center">
            <LandingPrimaryCta variant="outline" />
          </div>
        </div>
      </PlayOnView>
    </section>
  );
}
