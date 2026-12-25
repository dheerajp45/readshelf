"use client";

import type { CSSProperties, PointerEvent } from "react";
import { useEffect, useRef, useState } from "react";
import { Bookmark, Check, Laptop, Smartphone, StickyNote, X } from "lucide-react";
import { PlayOnView } from "@/components/landing/landing-motion";
import { BookStage } from "@/components/open-book/open-book";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { SELECTED_CONTROL } from "@/lib/selected-control";

const RIBBON_CLIP = "polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)";

/** Start delay for a landing animation (landing.css). */
function delay(ms: number): CSSProperties {
  return { "--d": `${ms}ms` } as CSSProperties;
}

type CoverTint = "blue" | "green" | "yellow" | "pink" | "neutral";

const COVER_TINT_VAR: Record<CoverTint, string> = {
  blue: "color-mix(in srgb, var(--color-r5-dot-blue) 20%, var(--color-r5-surface))",
  green: "color-mix(in srgb, var(--color-r5-dot-green) 20%, var(--color-r5-surface))",
  yellow: "color-mix(in srgb, var(--color-r5-dot-yellow) 22%, var(--color-r5-surface))",
  pink: "color-mix(in srgb, var(--color-r5-dot-pink) 20%, var(--color-r5-surface))",
  neutral: "var(--color-r5-cover-blank)",
};

function TypographicCover({
  title,
  author,
  tint,
  compact = false,
  mini = false,
  ribbon = false,
}: {
  title: string;
  author: string;
  tint: CoverTint;
  compact?: boolean;
  /** Small enough for four on the public shelf preview, with the longest title word intact. */
  mini?: boolean;
  ribbon?: boolean;
}) {
  return (
    <div
      className={[
        "relative flex aspect-[2/3] flex-col justify-between overflow-hidden rounded-[6px] border-l-4 text-left",
        mini
          ? "w-[66px] shrink-0 px-1 py-1.5"
          : compact
            ? "w-14 shrink-0 p-2 sm:w-16 sm:p-2.5"
            : "w-full p-3",
      ].join(" ")}
      style={{
        background: COVER_TINT_VAR[tint],
        borderLeftColor: "color-mix(in srgb, var(--color-r5-fg) 18%, transparent)",
      }}
    >
      {ribbon ? (
        <span
          aria-hidden="true"
          className="bg-r5-accent absolute top-0 right-2 h-5 w-2.5"
          style={{ clipPath: RIBBON_CLIP }}
        />
      ) : null}
      <p
        className={[
          "text-r5-fg font-serif font-medium",
          mini
            ? "line-clamp-5 text-[7.5px] leading-[1.35]"
            : compact
              ? "line-clamp-3 pr-2 text-[9px] leading-[1.2]"
              : "line-clamp-5 text-[clamp(11px,1.05vw,14px)] leading-[1.25]",
        ].join(" ")}
      >
        {title}
      </p>
      {!compact && !mini ? (
        <p className="text-r5-fg-muted truncate font-sans text-[10px]">{author}</p>
      ) : null}
    </div>
  );
}

export function HeroReadingStage() {
  // The highlight and its note answer each other: hover with a mouse, tap on a touch screen.
  const [linked, setLinked] = useState(false);
  const linkEvents = {
    onPointerEnter: (e: PointerEvent) => {
      if (e.pointerType === "mouse") {
        setLinked(true);
      }
    },
    onPointerLeave: (e: PointerEvent) => {
      if (e.pointerType === "mouse") {
        setLinked(false);
      }
    },
    onPointerUp: (e: PointerEvent) => {
      if (e.pointerType !== "mouse") {
        setLinked((prev) => !prev);
      }
    },
  };

  return (
    <figure className="relative mx-auto w-full max-w-[420px] sm:max-w-[640px]">
      <div className="lm-hero-book open-book ob-spread-sm mt-4 ml-2 grid font-serif sm:mx-3 sm:min-h-[440px] sm:grid-cols-2">
        <BookStage ribbonClassName="lm-hero-ribbon" />

        {/* Left page, off the screen on phones */}
        <div className="text-r5-fg hidden flex-col pt-6 pr-9 pb-4 pl-7 sm:flex lg:max-xl:pr-7 lg:max-xl:pl-5">
          <p className="text-r5-fg-muted text-center text-[12px] italic">Middlemarch</p>
          <div className="mt-5 text-justify text-[14px] leading-[1.68] hyphens-auto">
            <p>
              Some discouragement, some faintness of heart at the new real future which replaces the
              imaginary, is not unusual, and we do not expect people to be deeply moved by what is
              not unusual.
            </p>
            <p className="indent-5">
              That element of tragedy which lies in the very fact of frequency, has not yet wrought
              itself into the coarse emotion of mankind; and perhaps our frames could hardly bear
              much of it.
            </p>
          </div>
          <p className="text-r5-fg-muted mt-auto pt-4 text-center text-[12px]">193</p>
        </div>

        {/* Right page */}
        <div className="text-r5-fg flex flex-col pt-6 pr-6 pb-4 pl-9 sm:pr-7 sm:pl-10 lg:max-xl:pr-5 lg:max-xl:pl-9">
          <p className="text-r5-fg-muted text-center text-[12px] italic">Chapter 20</p>
          <div className="mt-5 text-[17px] leading-[1.72] sm:text-justify sm:text-[14px] sm:leading-[1.68] sm:hyphens-auto">
            <p>
              <mark
                {...linkEvents}
                data-linked={linked}
                className="lm-link-mark bg-r5-hl-yellow text-r5-fg rounded-[3px] [box-decoration-break:clone] px-0.5"
              >
                If we had a keen vision and feeling of all ordinary human life, it would be like
                hearing the grass grow and the squirrel&apos;s heart beat,
              </mark>{" "}
              and we should die of that roar which lies on the other side of silence. As it is, the
              quickest of us walk about well wadded with stupidity.
            </p>
          </div>
          <p className="text-r5-fg-muted mt-auto pt-8 text-center text-[12px] sm:pt-4">194</p>
        </div>
      </div>

      {/* Paper note tucked over the corner of the right page */}
      <div
        {...linkEvents}
        data-linked={linked}
        className="lm-hero-note ob-note bg-r5-raised shadow-r5-raised relative z-10 mt-1 ml-auto w-[80%] rounded-[2px] bg-[linear-gradient(var(--color-r5-hl-yellow),var(--color-r5-hl-yellow))] p-4 sm:absolute sm:-right-1 sm:bottom-6 sm:mt-0 sm:w-[224px] sm:p-3.5"
      >
        <div className="text-r5-fg flex items-center justify-between gap-2 text-[13px]">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <StickyNote className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
            Note
          </span>
          <span className="tabular-nums">p. 194</span>
        </div>
        <p className="text-r5-fg mt-2 text-[14px] leading-[1.5] sm:text-[13px]">
          We get through the day by not noticing everything. Dorothea, alone in Rome, notices too
          much.
        </p>
      </div>

      <figcaption className="text-r5-fg-muted mt-5 flex items-center justify-between gap-4 text-[13px] sm:mx-3 sm:mt-14">
        <span>Middlemarch, George Eliot</span>
        <span className="flex w-[120px] shrink-0 items-center gap-2.5 tabular-nums">
          <Progress value={22} size="sm" aria-label="Illustrative reading progress: 22 percent" />
          22%
        </span>
      </figcaption>
    </figure>
  );
}

const SHELF_BOOKS: ReadonlyArray<{
  title: string;
  author: string;
  tint: CoverTint;
  status: "reading" | "done";
  pct?: number;
  finishedLabel?: string;
}> = [
  {
    title: "Designing Data-Intensive Applications",
    author: "Martin Kleppmann",
    tint: "blue",
    status: "reading",
    pct: 31,
  },
  {
    title: "Piranesi",
    author: "Susanna Clarke",
    tint: "green",
    status: "reading",
    pct: 88,
  },
  {
    title: "Thinking in Systems",
    author: "Donella H. Meadows",
    tint: "yellow",
    status: "reading",
    pct: 12,
  },
  {
    title: "The Left Hand of Darkness",
    author: "Ursula K. Le Guin",
    tint: "pink",
    status: "done",
    finishedLabel: "Nov 21",
  },
];

export function ContinueReadingShowcase() {
  return (
    <PlayOnView className="border-r5-border bg-r5-surface rounded-[16px] border p-6 sm:px-8 sm:pt-7 sm:pb-8">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-r5-fg text-[16px] font-semibold">Jump back in</h3>
        <span className="text-r5-fg-muted text-[13px]">Illustrative library</span>
      </div>

      {/* R5Resume card */}
      <div className="border-r5-border bg-r5-bg/50 mt-4 flex flex-col gap-4 rounded-[12px] border p-4 sm:flex-row sm:items-center sm:gap-5">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <TypographicCover title="Middlemarch" author="George Eliot" tint="blue" compact ribbon />
          <div className="min-w-0 flex-1">
            <p className="text-r5-fg-muted text-[13px]">Chapter 20 · Read 2 hours ago</p>
            <p className="text-r5-fg mt-0.5 truncate text-[16px] font-semibold">Middlemarch</p>
            <p className="text-r5-fg-muted truncate text-[13px]">George Eliot</p>
            <div className="mt-3 flex items-center gap-3">
              <Progress
                value={22}
                size="md"
                className="lm-fill max-w-[180px]"
                aria-label="Middlemarch progress: 22 percent"
              />
              <span className="text-r5-fg-muted shrink-0 text-[13px] tabular-nums">
                22% · p. 194 of 880
              </span>
            </div>
          </div>
        </div>
        <span
          aria-hidden="true"
          className="rounded-r5-md border-r5-border-strong bg-r5-surface text-r5-fg shadow-r5-control inline-flex h-8 shrink-0 items-center justify-center self-start border px-3 text-[13px] font-medium sm:self-center"
        >
          Resume
        </span>
      </div>

      {/* On your shelf */}
      <div className="mt-7">
        <h4 className="text-r5-fg text-[14px] font-semibold">On your shelf</h4>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {SHELF_BOOKS.map((book, i) => (
            <div key={book.title} className="lm-book lm-rise min-w-0" style={delay(300 + i * 90)}>
              <div className="lm-cover">
                <TypographicCover title={book.title} author={book.author} tint={book.tint} />
              </div>
              <p className="text-r5-fg mt-2.5 truncate text-[14px] font-medium">{book.title}</p>
              <p className="text-r5-fg-muted truncate text-[13px]">{book.author}</p>
              <div className="mt-2 flex h-5 items-center gap-2">
                {book.status === "reading" ? (
                  <>
                    <Progress
                      value={book.pct ?? 0}
                      size="sm"
                      className="lm-fill flex-1"
                      aria-label={`${book.title}: ${book.pct}% read`}
                    />
                    <span className="text-r5-fg-muted shrink-0 text-[13px] tabular-nums">
                      {book.pct}%
                    </span>
                  </>
                ) : (
                  <>
                    <span className="rounded-r5-pill bg-r5-success-soft text-r5-success inline-flex h-5 items-center gap-1 px-2 text-[12px] font-medium">
                      <Check className="size-3" strokeWidth={2} aria-hidden="true" />
                      Finished
                    </span>
                    <span className="text-r5-fg-muted truncate text-[12px]">
                      {book.finishedLabel}
                    </span>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </PlayOnView>
  );
}

/** Full token names: Tailwind drops theme variables it cannot find written out in the source. */
const HIGHLIGHT_COLOURS = [
  {
    id: "yellow",
    label: "Yellow",
    fill: "var(--color-r5-hl-yellow)",
    dot: "var(--color-r5-dot-yellow)",
  },
  {
    id: "green",
    label: "Green",
    fill: "var(--color-r5-hl-green)",
    dot: "var(--color-r5-dot-green)",
  },
  {
    id: "blue",
    label: "Blue",
    fill: "var(--color-r5-hl-blue)",
    dot: "var(--color-r5-dot-blue)",
  },
  {
    id: "pink",
    label: "Pink",
    fill: "var(--color-r5-hl-pink)",
    dot: "var(--color-r5-dot-pink)",
  },
] as const;

type NotesTab = "all" | "highlights" | "bookmarks";

export function NotesHighlightsShowcase() {
  const [tab, setTab] = useState<NotesTab>("all");
  const [pulsePassage, setPulsePassage] = useState(false);
  const [colour, setColour] = useState<(typeof HIGHLIGHT_COLOURS)[number]>(HIGHLIGHT_COLOURS[1]);
  const [recoloured, setRecoloured] = useState(false);

  const showHighlight = tab === "all" || tab === "highlights";
  const showBookmark = tab === "all" || tab === "bookmarks";

  function handleJump() {
    setPulsePassage(true);
    window.setTimeout(() => setPulsePassage(false), 1200);
  }

  return (
    <div className="lg:border-r5-border lg:bg-r5-surface lg:overflow-hidden lg:rounded-[16px] lg:border">
      <div className="grid grid-cols-1 gap-12 lg:grid-cols-[1fr_380px] lg:gap-0">
        {/* Reader page */}
        <PlayOnView className="open-book ob-below-lg lg:border-r5-border lg:bg-r5-surface mt-4 mb-6 ml-2 flex flex-col justify-between py-6 pr-6 pl-9 sm:py-10 sm:pr-10 sm:pl-12 lg:m-0 lg:border-r lg:p-12">
          <BookStage className="lg:hidden" />
          <div>
            <div className="text-r5-fg-muted flex items-center justify-between gap-4 text-[13px]">
              <span>Book IV · Meditations</span>
              <span className="tabular-nums">p. 31 of 212</span>
            </div>

            <div className="text-r5-fg mt-8 space-y-5 font-serif text-[17px] leading-[1.75] sm:text-[19px]">
              <p>
                People seek retreats for themselves, houses in the country, sea-shores, and
                mountains; and you too are wont to desire such things very much. But this is
                altogether a mark of the most common sort of person.
              </p>
              <p>
                <mark
                  key={colour.id}
                  style={{ "--hl": colour.fill } as CSSProperties}
                  className={[
                    recoloured ? "lm-resweep" : "",
                    "lm-highlight text-r5-fg rounded-[3px] px-0.5 transition-shadow duration-200",
                    pulsePassage ? "shadow-[0_0_0_3px_var(--color-r5-focus)]" : "",
                  ].join(" ")}
                >
                  Nowhere either with more quiet or more freedom from trouble does a man retire than
                  into his own soul,
                </mark>{" "}
                particularly when he has within him such thoughts that by looking into them he is
                immediately in perfect tranquillity.
              </p>
              <p>Constantly then give to yourself this retreat, and renew yourself.</p>
            </div>
          </div>

          <div className="border-r5-border mt-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t pt-4">
            <p className="text-r5-fg-muted text-[13px]">
              Marcus Aurelius, tr. George Long · illustrative
            </p>
            <div role="group" aria-label="Try a highlight colour" className="-mx-2 flex">
              {HIGHLIGHT_COLOURS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-label={option.label}
                  aria-pressed={colour.id === option.id}
                  title={option.label}
                  onClick={() => {
                    setRecoloured(true);
                    setColour(option);
                  }}
                  className="group rounded-r5-md inline-flex size-11 items-center justify-center focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none sm:size-9"
                >
                  <span
                    className="lm-swatch ring-offset-r5-surface group-aria-pressed:ring-r5-fg size-4 rounded-full ring-2 ring-transparent ring-offset-2"
                    style={{ backgroundColor: option.dot }}
                  />
                </button>
              ))}
            </div>
          </div>
        </PlayOnView>

        {/* Notes panel */}
        <PlayOnView className="border-r5-border bg-r5-bg flex flex-col rounded-[16px] border p-5 sm:p-6 lg:rounded-none lg:border-0">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-r5-fg text-[16px] font-semibold">Notes</h3>
            <span
              aria-hidden="true"
              className="rounded-r5-md text-r5-fg-muted inline-flex size-8 items-center justify-center"
            >
              <X className="size-4" strokeWidth={1.75} />
            </span>
          </div>

          {/* Segmented tabs (R5Tab) */}
          <div
            role="tablist"
            aria-label="Filter notes preview"
            className="bg-r5-muted mt-4 inline-flex w-full gap-0.5 rounded-[9px] p-[3px]"
          >
            {(
              [
                ["all", "All", 2],
                ["highlights", "Highlights", 1],
                ["bookmarks", "Bookmarks", 1],
              ] as const
            ).map(([id, label, count]) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setTab(id)}
                  className={[
                    "inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-[7px] px-2 text-[13px] font-medium transition-colors duration-150 focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none sm:min-h-8",
                    active ? SELECTED_CONTROL : "text-r5-fg-muted hover:text-r5-fg",
                  ].join(" ")}
                >
                  <span>{label}</span>
                  <span
                    className={["text-[12px] tabular-nums", active ? "" : "text-r5-fg-muted"].join(
                      " ",
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="lm-rise lm-solo-lg mt-4" style={delay(950)}>
            <div key={tab} className="lm-swap grid gap-3">
              {showHighlight ? (
                <article className="border-r5-border bg-r5-surface rounded-[12px] border p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-r5-fg inline-flex items-center gap-2 text-[13px] font-medium">
                      <span
                        className="size-2 shrink-0 rounded-full transition-colors duration-150"
                        style={{ backgroundColor: colour.dot }}
                        aria-hidden="true"
                      />
                      Highlight with note
                    </span>
                    <span className="text-r5-fg-muted text-[13px] tabular-nums">p. 31</span>
                  </div>
                  <blockquote
                    style={{ borderLeftColor: colour.dot }}
                    className="text-r5-fg-muted mt-2.5 border-l-2 pl-3 font-serif text-[13px] leading-[1.55] italic transition-colors duration-150"
                  >
                    &ldquo;Nowhere either with more quiet or more freedom from trouble does a man
                    retire than into his own soul…&rdquo;
                  </blockquote>
                  <p className="text-r5-fg mt-2.5 text-[14px] leading-[1.55]">
                    The retreat is attention, not a place. Ten quiet minutes before work counts.
                  </p>
                  <div className="border-r5-border mt-3 border-t pt-3">
                    {/* Pull the ghost buttons left so their labels align with the note text. */}
                    <div className="-ml-3 flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="min-h-11 sm:min-h-8"
                        onClick={handleJump}
                      >
                        Go to passage
                      </Button>
                      <span
                        aria-hidden="true"
                        className="rounded-r5-md text-r5-fg-muted inline-flex h-8 items-center px-3 text-[13px] font-medium"
                      >
                        Edit note
                      </span>
                    </div>
                  </div>
                </article>
              ) : null}

              {showBookmark ? (
                <div className="border-r5-border bg-r5-surface flex items-center justify-between gap-3 rounded-[12px] border px-4 py-3">
                  <span className="text-r5-fg inline-flex min-w-0 items-center gap-2 text-[14px] font-medium">
                    <Bookmark
                      className="text-r5-accent size-4 shrink-0"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span className="truncate">Book IV, opening</span>
                  </span>
                  <span className="text-r5-fg-muted shrink-0 text-[13px] tabular-nums">p. 30</span>
                </div>
              ) : null}
            </div>
          </div>
        </PlayOnView>
      </div>
    </div>
  );
}

export function CrossDeviceShowcase() {
  const [jumped, setJumped] = useState(false);

  return (
    <div className="relative">
      {/* Laptop card */}
      <PlayOnView className="border-r5-nav-bg bg-r5-surface sm:border-r5-border mx-3 rounded-t-[14px] border-[7px] border-b-[10px] p-4 sm:mx-0 sm:rounded-[16px] sm:border sm:p-6 lg:mr-14">
        <div className="border-r5-border flex items-center justify-between gap-3 border-b pb-3">
          <span className="text-r5-fg inline-flex items-center gap-2 text-[14px] font-medium">
            <Laptop className="text-r5-fg-muted size-4" strokeWidth={1.75} aria-hidden="true" />
            Laptop
          </span>
          <span
            key={jumped ? "after" : "before"}
            className="lm-swap text-r5-fg-muted text-[13px] tabular-nums"
          >
            {jumped ? "Chapter 20 · p. 195" : "Chapter 20 · p. 194"}
          </span>
        </div>

        {/* R5Banner accent */}
        <div
          style={delay(1250)}
          className="lm-rise rounded-r5-md border-r5-accent/20 bg-r5-accent-soft text-r5-accent-ink mt-4 flex flex-wrap items-center justify-between gap-3 border px-3.5 py-2.5 text-[13px]"
        >
          <span>
            {jumped ? "Moved to p. 195 from your phone." : "You reached p. 195 on your phone."}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 sm:min-h-8"
            onClick={() => setJumped((prev) => !prev)}
          >
            {jumped ? "Back to p. 194" : "Jump there"}
          </Button>
        </div>

        {/* Two pages side by side; jumping slides from one to the other. */}
        <div className="lm-fade text-r5-fg mt-5 overflow-hidden font-serif text-[15px] leading-[1.7]">
          <div
            className={`lm-track grid w-[200%] grid-cols-2 ${jumped ? "-translate-x-1/2" : "translate-x-0"}`}
          >
            <p aria-hidden={jumped} className="pr-3">
              If we had a keen vision and feeling of all ordinary human life, it would be like
              hearing the grass grow and the squirrel&apos;s heart beat, and we should die of that
              roar which lies on the other side of silence.
            </p>
            <p aria-hidden={!jumped} className="pl-1">
              <span className="bg-r5-accent-soft rounded-[4px] [box-decoration-break:clone] px-1 py-0.5">
                Elements of grandeur which were once familiar now appeared in sharper relief against
                the quiet afternoon light.
              </span>
            </p>
          </div>
        </div>
      </PlayOnView>

      {/* Laptop base, phones only */}
      <div
        aria-hidden="true"
        className="bg-r5-border-strong h-2.5 rounded-t-[2px] rounded-b-[10px] sm:hidden"
      />

      {/* Phone frame */}
      <PlayOnView className="relative z-10">
        <div
          style={delay(450)}
          className="lm-from-right lm-solo-sm border-r5-nav-bg bg-r5-surface shadow-r5-raised sm:border-r5-border-strong relative z-10 mx-auto mt-8 w-[232px] rounded-[32px] border-[7px] p-4 pt-3 sm:mt-[-32px] sm:mr-0 sm:w-[244px] sm:rounded-[28px] sm:border sm:p-5"
        >
          <span
            aria-hidden="true"
            className="bg-r5-nav-bg mx-auto mb-3 block h-1.5 w-14 rounded-full sm:hidden"
          />
          <div className="border-r5-border flex items-center justify-between gap-2 border-b pb-3">
            <span className="text-r5-fg inline-flex items-center gap-1.5 text-[13px] font-medium">
              <Smartphone
                className="text-r5-fg-muted size-3.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              Phone
            </span>
            <span
              style={delay(1000)}
              className="lm-pop rounded-r5-pill bg-r5-success-soft text-r5-success inline-flex h-5 items-center gap-1 px-2 text-[12px] font-medium"
            >
              <Check className="size-3" strokeWidth={2} aria-hidden="true" />
              Saved
            </span>
          </div>

          <p className="text-r5-fg-muted mt-4 text-[13px] tabular-nums">Chapter 20 · p. 195</p>
          <p className="text-r5-fg mt-2 font-serif text-[14px] leading-[1.6]">
            Elements of grandeur which were once familiar now appeared in sharper relief.
          </p>

          <div className="mt-4 flex items-center gap-3">
            <Progress
              value={22}
              size="sm"
              className="lm-fill flex-1"
              style={delay(700)}
              aria-label="Phone reading progress: 22 percent"
            />
            <span className="text-r5-fg-muted text-[13px] tabular-nums">22%</span>
          </div>
        </div>
      </PlayOnView>
    </div>
  );
}

const INITIAL_SHELF_VISIBILITY: ReadonlyArray<{
  id: string;
  title: string;
  author: string;
  tint: CoverTint;
  visible: boolean;
}> = [
  { id: "middlemarch", title: "Middlemarch", author: "George Eliot", tint: "blue", visible: true },
  { id: "piranesi", title: "Piranesi", author: "Susanna Clarke", tint: "green", visible: true },
  {
    id: "left-hand",
    title: "The Left Hand of Darkness",
    author: "Ursula K. Le Guin",
    tint: "pink",
    visible: true,
  },
  {
    id: "distributed",
    title: "Distributed Systems — lecture notes",
    author: "",
    tint: "neutral",
    visible: false,
  },
];

export function PrivateShelfShowcase() {
  const [books, setBooks] = useState(INITIAL_SHELF_VISIBILITY);
  const shownCount = books.filter((b) => b.visible).length;
  const shelfOn = shownCount > 0;

  function toggleBook(id: string) {
    setBooks((prev) =>
      prev.map((book) => (book.id === id ? { ...book, visible: !book.visible } : book)),
    );
  }

  return (
    <PlayOnView className="border-r5-border bg-r5-surface rounded-[16px] border p-6">
      <div className="flex items-start justify-between gap-4 pb-5">
        <div>
          <h3 className="text-r5-fg text-[16px] font-semibold">Public shelf</h3>
          <p className="text-r5-fg-muted mt-1 text-[13px]">
            Visible at <span className="font-mono text-[12px]">/u/maya</span> ·{" "}
            <span key={shownCount} className="lm-swap inline-block">
              {shownCount} of 13 books shown
            </span>
          </p>
        </div>
        <span
          style={delay(1250)}
          className={[
            "lm-pop rounded-r5-pill inline-flex h-5 shrink-0 items-center px-2.5 text-[12px] font-medium",
            shelfOn ? "bg-r5-accent-soft text-r5-accent-ink" : "bg-r5-muted text-r5-fg-muted",
          ].join(" ")}
        >
          {shelfOn ? "On" : "Off"}
        </span>
      </div>

      {/* What visitors see. The switches below say the same thing to screen readers. */}
      <div
        aria-hidden="true"
        className="border-r5-border-strong relative mb-5 flex h-[107px] items-end border-b-4"
      >
        <p
          className={`text-r5-fg-muted absolute inset-0 grid place-items-center text-[13px] transition-opacity duration-150 ${shelfOn ? "opacity-0" : "opacity-100"}`}
        >
          Visitors see nothing
        </p>
        {books.map((book, i) => (
          <div key={book.id} data-shown={book.visible} className="lm-slot">
            <div className="lm-pop w-[66px]" style={delay(950 + i * 130)}>
              <TypographicCover title={book.title} author={book.author} tint={book.tint} mini />
            </div>
          </div>
        ))}
      </div>

      <ul className="divide-r5-border border-r5-border divide-y border-t">
        {books.map((book, i) => (
          <li
            key={book.id}
            style={delay(i * 130)}
            className="lm-rise flex items-center justify-between gap-4 py-3.5"
          >
            <div className="min-w-0">
              <p className="text-r5-fg truncate text-[14px] font-medium">{book.title}</p>
              {!book.visible ? <p className="text-r5-fg-muted text-[13px]">Private</p> : null}
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={book.visible}
              aria-label={`Show ${book.title} on public shelf`}
              onClick={() => toggleBook(book.id)}
              style={delay(850 + i * 130)}
              className={[
                "lm-switch relative inline-flex after:absolute after:-inset-x-1 after:-inset-y-3 h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors duration-150 focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none",
                book.visible ? "bg-r5-accent" : "bg-r5-border-strong",
              ].join(" ")}
            >
              <span
                aria-hidden="true"
                className={[
                  "bg-r5-surface shadow-r5-control size-4 rounded-full transition-transform duration-150",
                  book.visible ? "translate-x-4" : "translate-x-0",
                ].join(" ")}
              />
            </button>
          </li>
        ))}
      </ul>
    </PlayOnView>
  );
}

const HEATMAP_LEVELS: ReadonlyArray<string> = [
  "var(--color-r5-muted)",
  "color-mix(in srgb, var(--color-r5-accent) 22%, var(--color-r5-surface))",
  "color-mix(in srgb, var(--color-r5-accent) 44%, var(--color-r5-surface))",
  "color-mix(in srgb, var(--color-r5-accent) 70%, var(--color-r5-surface))",
  "var(--color-r5-accent)",
];

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/** Deterministic pseudo-random sample levels (53 cols x 7 rows) — no hydration drift. */
const SAMPLE_HEATMAP: ReadonlyArray<ReadonlyArray<number>> = Array.from({ length: 53 }, (_, col) =>
  Array.from({ length: 7 }, (_, row) => {
    // Keep last 6 days active to match "Current streak: 6 days"
    if (col === 52 && row >= 1) {
      return row === 6 ? 3 : ((row * 3 + col) % 3) + 1;
    }
    const seed = ((col + 1) * 37 + (row + 1) * 19 + col * row * 7) % 29;
    if (seed < 11) {
      return 0;
    }
    if (seed < 18) {
      return 1;
    }
    if (seed < 23) {
      return 2;
    }
    if (seed < 27) {
      return 3;
    }
    return 4;
  }),
);

/** Cell size plus gap in the sample heatmap. */
const HEATMAP_STEP = 13;

/** Sample minutes that agree with the stats: today is 42 min and this week adds up to 1 hr 52. */
function sampleDayLabel(col: number, row: number): string {
  const level = SAMPLE_HEATMAP[col]?.[row] ?? 0;
  const isToday = col === 52 && row === 6;
  const spread = (col * 5 + row * 3) % 8;
  let minutes = [0, 3 + spread, 12 + spread, 30 + spread, 55 + spread][level];
  if (col === 52) {
    minutes = isToday ? 42 : level && 14;
  }
  return `${isToday ? "Today" : WEEKDAYS[row]} · ${minutes ? `${minutes} min` : "No reading"}`;
}

const ANALYTICS_STATS = [
  { label: "Today", value: "42 min" },
  { label: "This week", value: "1 hr 52 min" },
  { label: "Current streak", value: "6 days" },
  { label: "Longest streak", value: "23 days" },
] as const;

export function AnalyticsPreviewShowcase() {
  const heatmapRef = useRef<HTMLDivElement>(null);
  const [day, setDay] = useState<{ label: string; x: number; y: number } | null>(null);
  const hasDay = day !== null;

  // A tapped label stays until the next tap anywhere.
  useEffect(() => {
    if (!hasDay) {
      return;
    }
    const clear = () => setDay(null);
    document.addEventListener("pointerdown", clear);
    return () => document.removeEventListener("pointerdown", clear);
  }, [hasDay]);

  function showDay(e: PointerEvent<HTMLDivElement>) {
    const box = heatmapRef.current?.getBoundingClientRect();
    if (!box) {
      return;
    }
    const grid = e.currentTarget.getBoundingClientRect();
    const col = Math.min(52, Math.max(0, Math.floor((e.clientX - grid.left) / HEATMAP_STEP)));
    const row = Math.min(6, Math.max(0, Math.floor((e.clientY - grid.top) / HEATMAP_STEP)));
    setDay({
      label: sampleDayLabel(col, row),
      x: grid.left - box.left + col * HEATMAP_STEP,
      y: grid.top - box.top + row * HEATMAP_STEP,
    });
  }

  return (
    <PlayOnView className="border-r5-border bg-r5-surface min-w-0 rounded-[16px] border p-6 lg:p-8">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-r5-fg text-[16px] font-semibold">Reading time</h3>
        <span className="text-r5-fg-muted text-[13px]">Preview with sample data</span>
      </div>

      <div className="xl:mt-7 xl:grid xl:grid-cols-[1fr_auto] xl:gap-10">
        <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4 xl:mt-0 xl:grid-cols-2 xl:content-between">
          {ANALYTICS_STATS.map((stat, i) => (
            <div key={stat.label} className="lm-rise" style={delay(i * 80)}>
              <dt className="text-r5-fg-muted text-[13px]">{stat.label}</dt>
              <dd className="text-r5-fg mt-1 text-[22px] leading-[1.2] font-semibold tracking-[-0.02em] whitespace-nowrap tabular-nums sm:text-[24px] lg:text-[22px]">
                {stat.value}
              </dd>
            </div>
          ))}
        </dl>

        <div className="border-r5-border mt-7 min-w-0 border-t pt-5 xl:mt-0 xl:border-t-0 xl:border-l xl:pt-0 xl:pl-10">
          <p className="text-r5-fg text-[13px] font-medium">Last 365 days</p>

          <div ref={heatmapRef} className="relative mt-3">
            {day ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute z-10 size-[10px]"
                style={{ left: day.x, top: day.y }}
              >
                <span className="outline-r5-fg absolute inset-0 rounded-[2px] outline-2" />
                <span className="lm-swap bg-r5-nav-bg text-r5-nav-active rounded-r5-sm absolute bottom-full left-1/2 mb-2 -translate-x-1/2 px-2 py-1 text-[12px] font-medium whitespace-nowrap tabular-nums">
                  {day.label}
                </span>
              </div>
            ) : null}
            <div className="overflow-x-auto pb-1" onScroll={() => setDay(null)}>
              <div
                className="inline-flex items-start gap-2"
                role="img"
                aria-label="Sample 365-day reading activity heatmap showing steady reading across the year and a 6-day current streak"
              >
                <div className="text-r5-fg-muted grid shrink-0 grid-rows-7 gap-[3px] pr-1 font-mono text-[10px] leading-[10px]">
                  {WEEKDAYS.map((day) => (
                    <span key={day} className="flex h-[10px] items-center">
                      {day}
                    </span>
                  ))}
                </div>
                <div
                  className="grid grid-flow-col gap-[3px]"
                  onPointerMove={(e) => {
                    if (e.pointerType === "mouse") {
                      showDay(e);
                    }
                  }}
                  onPointerUp={showDay}
                  onPointerLeave={(e) => {
                    if (e.pointerType === "mouse") {
                      setDay(null);
                    }
                  }}
                >
                  {SAMPLE_HEATMAP.map((week, colIdx) => (
                    <div
                      key={colIdx}
                      className="lm-fade grid grid-rows-7 gap-[3px]"
                      style={delay(200 + colIdx * 18)}
                    >
                      {week.map((level, rowIdx) => {
                        const isToday = colIdx === 52 && rowIdx === 6;
                        return (
                          <span
                            key={rowIdx}
                            className={[
                              "size-[10px] rounded-[2px]",
                              isToday ? "shadow-[inset_0_0_0_1.5px_var(--color-r5-fg-muted)]" : "",
                            ].join(" ")}
                            style={{ backgroundColor: HEATMAP_LEVELS[level] }}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div className="text-r5-fg-muted mt-3 flex items-center justify-end gap-1.5 text-[12px]">
            <span>Less</span>
            {HEATMAP_LEVELS.map((color, idx) => (
              <span
                key={idx}
                aria-hidden="true"
                className="size-[10px] rounded-[2px]"
                style={{ backgroundColor: color }}
              />
            ))}
            <span>More</span>
          </div>
        </div>
      </div>
    </PlayOnView>
  );
}
