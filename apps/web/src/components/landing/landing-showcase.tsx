"use client";

import { useState } from "react";
import {
  Bookmark,
  Check,
  Laptop,
  Smartphone,
  StickyNote,
  X,
} from "lucide-react";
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
          className="absolute top-0 right-2 h-5 w-2.5 bg-r5-accent"
          style={{ clipPath: RIBBON_CLIP }}
        />
      ) : null}
      <p
        className={[
          "font-serif font-medium text-r5-fg",
          compact
            ? "line-clamp-3 text-[9px] leading-[1.2] pr-2"
            : "line-clamp-5 text-[clamp(11px,1.05vw,14px)] leading-[1.25]",
        ].join(" ")}
      >
        {title}
      </p>
      {!compact ? (
        <p className="truncate font-sans text-[10px] text-r5-fg-muted">{author}</p>
      ) : null}
    </div>
  );
}

export function HeroReadingStage() {
  return (
    <figure className="relative mx-auto w-full max-w-[560px] lg:mr-0">
      <div className="relative isolate pb-2 sm:pr-6">
        {/* Decorative ink-blue book board + stacked page edge */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-2 -right-2 -bottom-3 -left-2 -z-10 rounded-[14px] sm:-top-2.5 sm:right-3 sm:-bottom-3.5 sm:-left-3"
          style={{
            background: "color-mix(in srgb, var(--color-r5-accent) 24%, var(--color-r5-nav-bg))",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1.5 -right-0.5 -bottom-1.5 left-1.5 -z-10 rounded-[12px] border border-r5-border-strong bg-r5-surface sm:right-4.5 sm:-bottom-2"
        />

        {/* Open book page */}
        <div className="relative overflow-hidden rounded-[10px] border border-r5-border bg-r5-surface p-6 text-r5-fg sm:p-9">
          {/* Subtle left gutter shade */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-10"
            style={{
              background:
                "linear-gradient(90deg, color-mix(in srgb, var(--color-r5-fg) 6%, transparent), transparent)",
            }}
          />

          {/* Notched accent bookmark ribbon */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 right-7 h-10 w-5 bg-r5-accent sm:right-9"
            style={{ clipPath: RIBBON_CLIP }}
          />

          {/* Running head */}
          <div className="relative flex items-center justify-between gap-4 pr-8 font-mono text-[12px] tracking-[0.03em] text-r5-fg-muted uppercase">
            <span>CH. 20 · MIDDLEMARCH</span>
            <span className="shrink-0 tabular-nums">P. 194 / 880</span>
          </div>

          {/* Literary passage */}
          <div className="relative mt-7 space-y-5 font-serif text-[17px] leading-[1.75] text-r5-fg sm:text-[18px]">
            <p>
              To those who have looked at Rome with the quickening power of a knowledge which
              breathes a growing soul into all historic shapes, the ruins and galleries are a
              vast archive of human effort.
            </p>
            <p>
              <mark className="rounded-[3px] bg-r5-hl-yellow px-0.5 text-r5-fg [box-decoration-break:clone]">
                If we had a keen vision and feeling of all ordinary human life, it would be like
                hearing the grass grow and the squirrel&apos;s heart beat,
              </mark>{" "}
              and we should die of that roar which lies on the other side of silence.
            </p>
            <p>
              As it is, the quickest of us walk about well wadded with stupidity.
            </p>
          </div>

          {/* Page footer */}
          <div className="relative mt-8 flex items-center justify-between gap-4 border-t border-r5-border pt-4">
            <span className="inline-flex shrink-0 items-center gap-1.5 text-[13px] font-medium text-r5-fg">
              <Bookmark
                className="size-3.5 fill-r5-accent text-r5-accent"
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
              <span className="font-mono text-[12px] text-r5-fg-muted tabular-nums">22%</span>
            </div>
          </div>
        </div>

        {/* Overlaid raised note card */}
        <div className="relative z-10 mt-4 w-full rounded-[12px] border border-r5-border bg-r5-raised p-4 shadow-r5-raised sm:absolute sm:right-0 sm:bottom-14 sm:mt-0 sm:w-[272px]">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-r5-fg">
              <StickyNote
                className="size-3.5 text-r5-fg-muted"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              Note
            </span>
            <span className="font-mono text-[12px] text-r5-fg-muted tabular-nums">P. 194</span>
          </div>
          <p className="mt-2.5 text-[14px] leading-[1.55] text-r5-fg">
            We get through the day by not noticing everything. Dorothea, alone in Rome, notices
            too much.
          </p>
          <p className="mt-3 flex items-center gap-2 border-t border-r5-border pt-2.5 text-[12px] text-r5-fg-muted">
            <span className="size-2 shrink-0 rounded-full bg-r5-dot-yellow" aria-hidden="true" />
            Linked to your yellow highlight
          </p>
        </div>
      </div>

      <figcaption className="mt-4 text-[13px] text-r5-fg-muted">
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
    <div className="rounded-[16px] border border-r5-border bg-r5-surface p-6 sm:px-8 sm:pt-7 sm:pb-8">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[16px] font-semibold text-r5-fg">Jump back in</h3>
        <span className="text-[13px] text-r5-fg-muted">Illustrative library</span>
      </div>

      {/* R5Resume card */}
      <div className="mt-4 flex flex-col gap-4 rounded-[12px] border border-r5-border bg-r5-bg/50 p-4 sm:flex-row sm:items-center sm:gap-5">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <TypographicCover
            title="Middlemarch"
            author="George Eliot"
            tint="blue"
            compact
            ribbon
          />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] text-r5-fg-muted">Chapter 20 · Read 2 hours ago</p>
            <p className="mt-0.5 truncate text-[16px] font-semibold text-r5-fg">Middlemarch</p>
            <p className="truncate text-[13px] text-r5-fg-muted">George Eliot</p>
            <div className="mt-3 flex items-center gap-3">
              <Progress
                value={22}
                size="md"
                className="max-w-[180px]"
                aria-label="Middlemarch progress: 22 percent"
              />
              <span className="shrink-0 font-mono text-[12px] text-r5-fg-muted tabular-nums">
                22% · p. 194 / 880
              </span>
            </div>
          </div>
        </div>
        <span
          aria-hidden="true"
          className="inline-flex h-8 shrink-0 items-center justify-center self-start rounded-r5-md border border-r5-border-strong bg-r5-surface px-3 text-[13px] font-medium text-r5-fg shadow-r5-control sm:self-center"
        >
          Resume
        </span>
      </div>

      {/* On your shelf */}
      <div className="mt-7">
        <h4 className="text-[14px] font-semibold text-r5-fg">On your shelf</h4>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {SHELF_BOOKS.map((book) => (
            <div key={book.title} className="min-w-0">
              <TypographicCover title={book.title} author={book.author} tint={book.tint} />
              <p className="mt-2.5 truncate text-[14px] font-medium text-r5-fg">{book.title}</p>
              <p className="truncate text-[13px] text-r5-fg-muted">{book.author}</p>
              <div className="mt-2 flex h-5 items-center gap-2">
                {book.status === "reading" ? (
                  <>
                    <Progress
                      value={book.pct ?? 0}
                      size="sm"
                      className="flex-1"
                      aria-label={`${book.title}: ${book.pct}% read`}
                    />
                    <span className="shrink-0 font-mono text-[12px] text-r5-fg-muted tabular-nums">
                      {book.pct}%
                    </span>
                  </>
                ) : (
                  <>
                    <span className="inline-flex h-5 items-center gap-1 rounded-r5-pill bg-r5-success-soft px-2 text-[12px] font-medium text-r5-success">
                      <Check className="size-3" strokeWidth={2} aria-hidden="true" />
                      Finished
                    </span>
                    <span className="truncate text-[12px] text-r5-fg-muted">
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
    <div className="overflow-hidden rounded-[16px] border border-r5-border bg-r5-surface">
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px]">
        {/* Reader page */}
        <div className="flex flex-col justify-between border-b border-r5-border p-6 sm:p-10 lg:border-r lg:border-b-0 lg:p-12">
          <div>
            <div className="flex items-center justify-between gap-4 font-mono text-[12px] tracking-[0.03em] text-r5-fg-muted uppercase">
              <span>BOOK IV · MEDITATIONS</span>
              <span className="tabular-nums">P. 31 / 212</span>
            </div>

            <div className="mt-8 space-y-5 font-serif text-[17px] leading-[1.75] text-r5-fg sm:text-[19px]">
              <p>
                People seek retreats for themselves, houses in the country, sea-shores, and
                mountains; and you too are wont to desire such things very much. But this is
                altogether a mark of the most common sort of person.
              </p>
              <p>
                <mark
                  className={[
                    "rounded-[3px] bg-r5-hl-green px-0.5 text-r5-fg transition-shadow duration-200 [box-decoration-break:clone]",
                    pulsePassage ? "shadow-[0_0_0_3px_var(--color-r5-focus)]" : "",
                  ].join(" ")}
                >
                  Nowhere either with more quiet or more freedom from trouble does a man retire
                  than into his own soul,
                </mark>{" "}
                particularly when he has within him such thoughts that by looking into them he is
                immediately in perfect tranquillity.
              </p>
              <p>
                Constantly then give to yourself this retreat, and renew yourself.
              </p>
            </div>
          </div>

          <p className="mt-8 border-t border-r5-border pt-4 text-[13px] text-r5-fg-muted">
            Marcus Aurelius, tr. George Long · illustrative
          </p>
        </div>

        {/* Notes panel */}
        <div className="flex flex-col bg-r5-bg p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[16px] font-semibold text-r5-fg">Notes</h3>
            <span
              aria-hidden="true"
              className="inline-flex size-8 items-center justify-center rounded-r5-md text-r5-fg-muted"
            >
              <X className="size-4" strokeWidth={1.75} />
            </span>
          </div>

          {/* Segmented tabs (R5Tab) */}
          <div
            role="tablist"
            aria-label="Filter notes preview"
            className="mt-4 inline-flex w-full gap-0.5 rounded-[9px] bg-r5-muted p-[3px]"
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
                    className={[
                      "font-mono text-[11px] tabular-nums",
                      active ? "" : "text-r5-fg-muted",
                    ].join(" ")}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-4 grid gap-3">
            {showHighlight ? (
              <article className="rounded-[12px] border border-r5-border bg-r5-surface p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-[13px] font-medium text-r5-fg">
                    <span
                      className="size-2 shrink-0 rounded-full bg-r5-dot-green"
                      aria-hidden="true"
                    />
                    Highlight with note
                  </span>
                  <span className="font-mono text-[12px] text-r5-fg-muted tabular-nums">
                    P. 31
                  </span>
                </div>
                <blockquote className="mt-2.5 border-l-2 border-r5-dot-green pl-3 font-serif text-[13px] leading-[1.55] text-r5-fg-muted italic">
                  &ldquo;Nowhere either with more quiet or more freedom from trouble does a man
                  retire than into his own soul…&rdquo;
                </blockquote>
                <p className="mt-2.5 text-[14px] leading-[1.55] text-r5-fg">
                  The retreat is attention, not a place. Ten quiet minutes before work counts.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-r5-border pt-3">
                  <Button type="button" variant="ghost" size="sm" onClick={handleJump}>
                    Go to passage
                  </Button>
                  <span
                    aria-hidden="true"
                    className="inline-flex h-8 items-center rounded-r5-md px-3 text-[13px] font-medium text-r5-fg-muted"
                  >
                    Edit note
                  </span>
                </div>
              </article>
            ) : null}

            {showBookmark ? (
              <div className="flex items-center justify-between gap-3 rounded-[12px] border border-r5-border bg-r5-surface px-4 py-3">
                <span className="inline-flex min-w-0 items-center gap-2 text-[14px] font-medium text-r5-fg">
                  <Bookmark
                    className="size-4 shrink-0 text-r5-accent"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span className="truncate">Book IV, opening</span>
                </span>
                <span className="shrink-0 font-mono text-[12px] text-r5-fg-muted tabular-nums">
                  P. 30
                </span>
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
      <div className="rounded-[16px] border border-r5-border bg-r5-surface p-5 sm:p-6 lg:mr-14">
        <div className="flex items-center justify-between gap-3 border-b border-r5-border pb-3">
          <span className="inline-flex items-center gap-2 text-[14px] font-medium text-r5-fg">
            <Laptop className="size-4 text-r5-fg-muted" strokeWidth={1.75} aria-hidden="true" />
            Laptop
          </span>
          <span className="font-mono text-[12px] text-r5-fg-muted tabular-nums">
            {jumped ? "CH. 20 · P. 195" : "CH. 20 · P. 194"}
          </span>
        </div>

        {/* R5Banner accent */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-r5-md border border-r5-accent/20 bg-r5-accent-soft px-3.5 py-2.5 text-[13px] text-r5-accent-ink">
          <span>
            {jumped
              ? "Moved to p. 195 from your phone."
              : "You reached p. 195 on your phone."}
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

        <div className="mt-5 space-y-3 font-serif text-[15px] leading-[1.7] text-r5-fg">
          <p className={jumped ? "text-r5-fg-muted" : ""}>
            If we had a keen vision and feeling of all ordinary human life, it would be like
            hearing the grass grow and the squirrel&apos;s heart beat.
          </p>
          <p className={jumped ? "rounded-[4px] bg-r5-accent-soft px-2 py-1" : "text-r5-fg-muted"}>
            Elements of grandeur which were once familiar now appeared in sharper relief against
            the quiet afternoon light.
          </p>
        </div>
      </div>

      {/* Phone frame */}
      <div className="relative z-10 mt-5 w-full rounded-[28px] border border-r5-border-strong bg-r5-surface p-5 shadow-r5-raised sm:mt-[-32px] sm:ml-auto sm:w-[244px]">
        <div className="flex items-center justify-between gap-2 border-b border-r5-border pb-3">
          <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-r5-fg">
            <Smartphone
              className="size-3.5 text-r5-fg-muted"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            Phone
          </span>
          <span className="inline-flex h-5 items-center gap-1 rounded-r5-pill bg-r5-success-soft px-2 text-[12px] font-medium text-r5-success">
            <Check className="size-3" strokeWidth={2} aria-hidden="true" />
            Saved
          </span>
        </div>

        <p className="mt-4 font-mono text-[12px] tracking-[0.03em] text-r5-fg-muted uppercase tabular-nums">
          CH. 20 · P. 195
        </p>
        <p className="mt-2 font-serif text-[14px] leading-[1.6] text-r5-fg">
          Elements of grandeur which were once familiar now appeared in sharper relief.
        </p>

        <div className="mt-4 flex items-center gap-3">
          <Progress
            value={22}
            size="sm"
            className="flex-1"
            aria-label="Phone reading progress: 22 percent"
          />
          <span className="font-mono text-[12px] text-r5-fg-muted tabular-nums">22%</span>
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
    <div className="rounded-[16px] border border-r5-border bg-r5-surface p-6">
      <div className="flex items-start justify-between gap-4 pb-5">
        <div>
          <h3 className="text-[16px] font-semibold text-r5-fg">Public shelf</h3>
          <p className="mt-1 text-[13px] text-r5-fg-muted">
            Visible at <span className="font-mono text-[12px]">/u/maya</span> · {shownCount} of 13
            books shown
          </p>
        </div>
        <span
          className={[
            "inline-flex h-5 shrink-0 items-center rounded-r5-pill px-2.5 text-[12px] font-medium",
            shelfOn
              ? "bg-r5-accent-soft text-r5-accent-ink"
              : "bg-r5-muted text-r5-fg-muted",
          ].join(" ")}
        >
          {shelfOn ? "On" : "Off"}
        </span>
      </div>

      <ul className="divide-y divide-r5-border border-t border-r5-border">
        {books.map((book) => (
          <li key={book.id} className="flex items-center justify-between gap-4 py-3.5">
            <div className="min-w-0">
              <p className="truncate text-[14px] font-medium text-r5-fg">{book.title}</p>
              {!book.visible ? (
                <p className="text-[13px] text-r5-fg-muted">Private</p>
              ) : null}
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
                  "size-4 rounded-full bg-r5-surface shadow-r5-control transition-transform duration-150",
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
    <div className="min-w-0 rounded-[16px] border border-r5-border bg-r5-surface p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[16px] font-semibold text-r5-fg">Reading time</h3>
        <span className="text-[13px] text-r5-fg-muted">Preview with sample data</span>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
        {ANALYTICS_STATS.map((stat) => (
          <div key={stat.label}>
            <dt className="text-[13px] text-r5-fg-muted">{stat.label}</dt>
            <dd className="mt-1 text-[22px] leading-[1.2] font-semibold tracking-[-0.02em] text-r5-fg tabular-nums sm:text-[24px] lg:text-[22px] xl:text-[26px]">
              {stat.value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-7 border-t border-r5-border pt-5">
        <p className="text-[13px] font-medium text-r5-fg">Last 365 days</p>

        <div className="mt-3 overflow-x-auto pb-1">
          <div className="inline-flex items-start gap-2" role="img" aria-label="Sample 365-day reading activity heatmap showing steady reading across the year and a 6-day current streak">
            <div className="grid shrink-0 grid-rows-7 gap-[3px] pr-1 font-mono text-[10px] leading-[10px] text-r5-fg-muted">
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
                          isToday ? "ring-1 ring-r5-fg ring-offset-1 ring-offset-r5-surface" : "",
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

        <div className="mt-3 flex items-center justify-end gap-1.5 text-[12px] text-r5-fg-muted">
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
