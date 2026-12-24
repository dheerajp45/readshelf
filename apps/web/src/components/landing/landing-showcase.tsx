"use client";

import { useState } from "react";
import { Bookmark, Check, Laptop, Smartphone, StickyNote, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { SELECTED_CONTROL } from "@/lib/selected-control";

const RIBBON_CLIP = "polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)";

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
  ribbon = false,
}: {
  title: string;
  author: string;
  tint: CoverTint;
  compact?: boolean;
  ribbon?: boolean;
}) {
  return (
    <div
      className={[
        "relative flex aspect-[2/3] flex-col justify-between overflow-hidden rounded-[6px] border-l-4 text-left",
        compact ? "w-14 shrink-0 p-2 sm:w-16 sm:p-2.5" : "w-full p-3",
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
          compact
            ? "line-clamp-3 pr-2 text-[9px] leading-[1.2]"
            : "line-clamp-5 text-[clamp(11px,1.05vw,14px)] leading-[1.25]",
        ].join(" ")}
      >
        {title}
      </p>
      {!compact ? (
        <p className="text-r5-fg-muted truncate font-sans text-[10px]">{author}</p>
      ) : null}
    </div>
  );
}

/**
 * Phone-only hardcover around a reading page: spine on the left, page stack on the right and
 * bottom. Only books get this, so they never read as another white card. Needs an `isolate` parent.
 */
function PhoneBookCover({ className }: { className: string }) {
  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 ${className}`}>
      <div
        className="absolute -top-2 -right-3 -bottom-4 -left-4 rounded-l-[5px] rounded-r-[12px]"
        style={{
          background: "color-mix(in srgb, var(--color-r5-accent) 24%, var(--color-r5-nav-bg))",
          boxShadow: "0 18px 32px -14px rgb(23 23 26 / 38%)",
        }}
      >
        <span className="absolute inset-y-0 left-2 w-px bg-white/25" />
      </div>
      <div className="border-r5-border-strong bg-r5-surface absolute top-1.5 -right-1.5 -bottom-2 left-0 rounded-r-[8px] border" />
      <div className="border-r5-border-strong bg-r5-surface absolute top-[3px] -right-[3px] -bottom-1 left-0 rounded-r-[8px] border" />
    </div>
  );
}

export function HeroReadingStage() {
  return (
    <figure className="relative mx-auto w-full max-w-[560px] lg:mr-0">
      <div className="relative pb-2 sm:pr-6">
        {/* The board wraps only the page, so on phones the note card sits below the book. */}
        <div className="relative isolate mt-2 mr-3 ml-4 sm:m-0">
          <PhoneBookCover className="sm:hidden" />
          {/* Decorative ink-blue book board + stacked page edge */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-2.5 -right-3 -bottom-5.5 -left-3 -z-10 hidden rounded-[14px] sm:block"
            style={{
              background: "color-mix(in srgb, var(--color-r5-accent) 24%, var(--color-r5-nav-bg))",
            }}
          />
          <div
            aria-hidden="true"
            className="border-r5-border-strong bg-r5-surface pointer-events-none absolute top-1.5 -right-1.5 -bottom-4 left-1.5 -z-10 hidden rounded-[12px] border sm:block"
          />

          {/* Open book page */}
          <div className="border-r5-border bg-r5-surface text-r5-fg relative overflow-hidden rounded-l-[2px] rounded-r-[8px] border px-6 pt-6 pb-10 sm:rounded-[10px] sm:p-9">
            {/* Subtle left gutter shade */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-6 sm:w-10"
              style={{
                background:
                  "linear-gradient(90deg, color-mix(in srgb, var(--color-r5-fg) 6%, transparent), transparent)",
              }}
            />

            {/* Notched accent bookmark ribbon */}
            <span
              aria-hidden="true"
              className="bg-r5-accent pointer-events-none absolute top-0 right-7 h-10 w-5 sm:right-9"
              style={{ clipPath: RIBBON_CLIP }}
            />

            {/* Running head */}
            <div className="text-r5-fg-muted relative flex items-center justify-between gap-4 pr-8 text-[13px]">
              <span>Chapter 20 · Middlemarch</span>
              <span className="shrink-0 tabular-nums">
                p. 194<span className="hidden sm:inline"> of 880</span>
              </span>
            </div>

            {/* Literary passage */}
            <div className="text-r5-fg relative mt-7 space-y-5 font-serif text-[17px] leading-[1.75] sm:text-[18px]">
              <p className="hidden sm:block">
                To those who have looked at Rome with the quickening power of a knowledge which
                breathes a growing soul into all historic shapes, the ruins and galleries are a vast
                archive of human effort.
              </p>
              <p>
                <mark className="bg-r5-hl-yellow text-r5-fg rounded-[3px] [box-decoration-break:clone] px-0.5">
                  If we had a keen vision and feeling of all ordinary human life, it would be like
                  hearing the grass grow and the squirrel&apos;s heart beat,
                </mark>{" "}
                and we should die of that roar which lies on the other side of silence.
              </p>
              <p>As it is, the quickest of us walk about well wadded with stupidity.</p>
            </div>

            {/* Page footer */}
            <div className="border-r5-border relative mt-8 flex items-center justify-between gap-4 border-t pt-4">
              <span className="text-r5-fg inline-flex shrink-0 items-center gap-1.5 text-[13px] font-medium">
                <Bookmark
                  className="fill-r5-accent text-r5-accent size-3.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                Bookmarked
              </span>
              <div className="flex min-w-0 flex-1 items-center justify-end gap-3">
                <Progress
                  value={22}
                  size="sm"
                  className="max-w-[120px]"
                  aria-label="Illustrative reading progress: 22 percent"
                />
                <span className="text-r5-fg-muted text-[13px] tabular-nums">22%</span>
              </div>
            </div>
          </div>
        </div>

        {/* Overlaid raised note card */}
        <div className="border-r5-border bg-r5-raised shadow-r5-raised relative z-10 -mt-3 ml-auto w-[84%] rounded-[4px] border bg-[linear-gradient(var(--color-r5-hl-yellow),var(--color-r5-hl-yellow))] p-4 sm:absolute sm:right-0 sm:bottom-14 sm:mt-0 sm:w-[272px] sm:rounded-[12px] sm:bg-none">
          <div className="flex items-center justify-between gap-2">
            <span className="text-r5-fg inline-flex items-center gap-1.5 text-[13px] font-medium">
              <StickyNote
                className="text-r5-fg-muted size-3.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              Note
            </span>
            <span className="text-r5-fg sm:text-r5-fg-muted text-[13px] tabular-nums">p. 194</span>
          </div>
          <p className="text-r5-fg mt-2.5 text-[14px] leading-[1.55]">
            We get through the day by not noticing everything. Dorothea, alone in Rome, notices too
            much.
          </p>
          <p className="border-r5-fg/15 text-r5-fg sm:border-r5-border sm:text-r5-fg-muted mt-3 flex items-center gap-2 border-t pt-2.5 text-[12px]">
            <span className="bg-r5-dot-yellow size-2 shrink-0 rounded-full" aria-hidden="true" />
            Linked to your yellow highlight
          </p>
        </div>
      </div>

      <figcaption className="text-r5-fg-muted mt-4 text-[13px]">
        Illustrative preview · Middlemarch, George Eliot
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
    <div className="border-r5-border bg-r5-surface rounded-[16px] border p-6 sm:px-8 sm:pt-7 sm:pb-8">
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
                className="max-w-[180px]"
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
          {SHELF_BOOKS.map((book) => (
            <div key={book.title} className="min-w-0">
              <TypographicCover title={book.title} author={book.author} tint={book.tint} />
              <p className="text-r5-fg mt-2.5 truncate text-[14px] font-medium">{book.title}</p>
              <p className="text-r5-fg-muted truncate text-[13px]">{book.author}</p>
              <div className="mt-2 flex h-5 items-center gap-2">
                {book.status === "reading" ? (
                  <>
                    <Progress
                      value={book.pct ?? 0}
                      size="sm"
                      className="flex-1"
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
    </div>
  );
}

type NotesTab = "all" | "highlights" | "bookmarks";

export function NotesHighlightsShowcase() {
  const [tab, setTab] = useState<NotesTab>("all");
  const [pulsePassage, setPulsePassage] = useState(false);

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
        <div className="border-r5-border bg-r5-surface relative isolate mt-2 mr-3 ml-4 flex flex-col justify-between rounded-l-[2px] rounded-r-[8px] border p-6 sm:p-10 lg:m-0 lg:rounded-none lg:border-0 lg:border-r lg:p-12">
          <PhoneBookCover className="lg:hidden" />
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
                  className={[
                    "bg-r5-hl-green text-r5-fg rounded-[3px] [box-decoration-break:clone] px-0.5 transition-shadow duration-200",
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

          <p className="border-r5-border text-r5-fg-muted mt-8 border-t pt-4 text-[13px]">
            Marcus Aurelius, tr. George Long · illustrative
          </p>
        </div>

        {/* Notes panel */}
        <div className="border-r5-border bg-r5-bg flex flex-col rounded-[16px] border p-5 sm:p-6 lg:rounded-none lg:border-0">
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
                    "inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-[7px] px-2 text-[13px] font-medium transition-colors duration-150 focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none sm:min-h-8",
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

          <div className="mt-4 grid gap-3">
            {showHighlight ? (
              <article className="border-r5-border bg-r5-surface rounded-[12px] border p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-r5-fg inline-flex items-center gap-2 text-[13px] font-medium">
                    <span
                      className="bg-r5-dot-green size-2 shrink-0 rounded-full"
                      aria-hidden="true"
                    />
                    Highlight with note
                  </span>
                  <span className="text-r5-fg-muted text-[13px] tabular-nums">p. 31</span>
                </div>
                <blockquote className="border-r5-dot-green text-r5-fg-muted mt-2.5 border-l-2 pl-3 font-serif text-[13px] leading-[1.55] italic">
                  &ldquo;Nowhere either with more quiet or more freedom from trouble does a man
                  retire than into his own soul…&rdquo;
                </blockquote>
                <p className="text-r5-fg mt-2.5 text-[14px] leading-[1.55]">
                  The retreat is attention, not a place. Ten quiet minutes before work counts.
                </p>
                <div className="border-r5-border mt-3 border-t pt-3">
                  {/* Pull the ghost buttons left so their labels align with the note text. */}
                  <div className="-ml-3 flex flex-wrap items-center gap-1.5">
                    <Button type="button" variant="ghost" size="sm" onClick={handleJump}>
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
      </div>
    </div>
  );
}

export function CrossDeviceShowcase() {
  const [jumped, setJumped] = useState(false);

  return (
    <div className="relative">
      {/* Laptop card */}
      <div className="border-r5-nav-bg bg-r5-surface sm:border-r5-border mx-3 rounded-t-[14px] border-[7px] border-b-[10px] p-4 sm:mx-0 sm:rounded-[16px] sm:border sm:p-6 lg:mr-14">
        <div className="border-r5-border flex items-center justify-between gap-3 border-b pb-3">
          <span className="text-r5-fg inline-flex items-center gap-2 text-[14px] font-medium">
            <Laptop className="text-r5-fg-muted size-4" strokeWidth={1.75} aria-hidden="true" />
            Laptop
          </span>
          <span className="text-r5-fg-muted text-[13px] tabular-nums">
            {jumped ? "Chapter 20 · p. 195" : "Chapter 20 · p. 194"}
          </span>
        </div>

        {/* R5Banner accent */}
        <div className="rounded-r5-md border-r5-accent/20 bg-r5-accent-soft text-r5-accent-ink mt-4 flex flex-wrap items-center justify-between gap-3 border px-3.5 py-2.5 text-[13px]">
          <span>
            {jumped ? "Moved to p. 195 from your phone." : "You reached p. 195 on your phone."}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setJumped((prev) => !prev)}
          >
            {jumped ? "Back to p. 194" : "Jump there"}
          </Button>
        </div>

        <div className="text-r5-fg mt-5 space-y-3 font-serif text-[15px] leading-[1.7]">
          <p className={jumped ? "text-r5-fg-muted" : ""}>
            If we had a keen vision and feeling of all ordinary human life, it would be like hearing
            the grass grow and the squirrel&apos;s heart beat.
          </p>
          <p className={jumped ? "bg-r5-accent-soft rounded-[4px] px-2 py-1" : "text-r5-fg-muted"}>
            Elements of grandeur which were once familiar now appeared in sharper relief against the
            quiet afternoon light.
          </p>
        </div>
      </div>

      {/* Laptop base, phones only */}
      <div
        aria-hidden="true"
        className="bg-r5-border-strong h-2.5 rounded-t-[2px] rounded-b-[10px] sm:hidden"
      />

      {/* Phone frame */}
      <div className="border-r5-nav-bg bg-r5-surface shadow-r5-raised sm:border-r5-border-strong relative z-10 mx-auto mt-8 w-[232px] rounded-[32px] border-[7px] p-4 pt-3 sm:mt-[-32px] sm:mr-0 sm:w-[244px] sm:rounded-[28px] sm:border sm:p-5">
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
          <span className="rounded-r5-pill bg-r5-success-soft text-r5-success inline-flex h-5 items-center gap-1 px-2 text-[12px] font-medium">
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
            className="flex-1"
            aria-label="Phone reading progress: 22 percent"
          />
          <span className="text-r5-fg-muted text-[13px] tabular-nums">22%</span>
        </div>
      </div>
    </div>
  );
}

const INITIAL_SHELF_VISIBILITY = [
  { id: "middlemarch", title: "Middlemarch", visible: true },
  { id: "piranesi", title: "Piranesi", visible: true },
  { id: "left-hand", title: "The Left Hand of Darkness", visible: true },
  { id: "distributed", title: "Distributed Systems — lecture notes", visible: false },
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
    <div className="border-r5-border bg-r5-surface rounded-[16px] border p-6">
      <div className="flex items-start justify-between gap-4 pb-5">
        <div>
          <h3 className="text-r5-fg text-[16px] font-semibold">Public shelf</h3>
          <p className="text-r5-fg-muted mt-1 text-[13px]">
            Visible at <span className="font-mono text-[12px]">/u/maya</span> · {shownCount} of 13
            books shown
          </p>
        </div>
        <span
          className={[
            "rounded-r5-pill inline-flex h-5 shrink-0 items-center px-2.5 text-[12px] font-medium",
            shelfOn ? "bg-r5-accent-soft text-r5-accent-ink" : "bg-r5-muted text-r5-fg-muted",
          ].join(" ")}
        >
          {shelfOn ? "On" : "Off"}
        </span>
      </div>

      <ul className="divide-r5-border border-r5-border divide-y border-t">
        {books.map((book) => (
          <li key={book.id} className="flex items-center justify-between gap-4 py-3.5">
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
              className={[
                "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors duration-150 focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none",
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
    </div>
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

const ANALYTICS_STATS = [
  { label: "Today", value: "42 min" },
  { label: "This week", value: "1 hr 52 min" },
  { label: "Current streak", value: "6 days" },
  { label: "Longest streak", value: "23 days" },
] as const;

export function AnalyticsPreviewShowcase() {
  return (
    <div className="border-r5-border bg-r5-surface min-w-0 rounded-[16px] border p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-r5-fg text-[16px] font-semibold">Reading time</h3>
        <span className="text-r5-fg-muted text-[13px]">Preview with sample data</span>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
        {ANALYTICS_STATS.map((stat) => (
          <div key={stat.label}>
            <dt className="text-r5-fg-muted text-[13px]">{stat.label}</dt>
            <dd className="text-r5-fg mt-1 text-[22px] leading-[1.2] font-semibold tracking-[-0.02em] tabular-nums sm:text-[24px] lg:text-[22px] xl:text-[26px]">
              {stat.value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="border-r5-border mt-7 border-t pt-5">
        <p className="text-r5-fg text-[13px] font-medium">Last 365 days</p>

        <div className="mt-3 overflow-x-auto pb-1">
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
            <div className="grid grid-flow-col gap-[3px]">
              {SAMPLE_HEATMAP.map((week, colIdx) => (
                <div key={colIdx} className="grid grid-rows-7 gap-[3px]">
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
  );
}
