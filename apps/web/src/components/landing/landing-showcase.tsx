"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Bookmark, Check, Highlighter, Laptop, Smartphone, StickyNote } from "lucide-react";

type HeroHighlightKey = "memory" | "dialogue";

const HERO_NOTES: Record<
  HeroHighlightKey,
  { label: string; page: string; body: string; saved: string }
> = {
  memory: {
    label: "Margin note",
    page: "p. 114",
    body: "Compare with Bachelard's question on light from bare stone — memory as shelter.",
    saved: "Illustrative note",
  },
  dialogue: {
    label: "Margin note",
    page: "p. 114",
    body: "A private library isn't a trophy case; it's a record of how your thinking changed.",
    saved: "Illustrative note",
  },
};

type StudyTab = "all" | "highlights" | "bookmarks";

type StudyItem = {
  id: string;
  kind: "highlight" | "bookmark";
  page: string;
  tag: string;
  quote?: string;
  note: string;
};

const INITIAL_STUDY_ITEMS: Array<StudyItem> = [
  {
    id: "s1",
    kind: "highlight",
    page: "p. 34",
    tag: "Highlight · Note",
    quote:
      "An entire past comes to dwell in a new house. The old saying: 'We bring our lares with us' has many variations.",
    note: "Portable memory — every new shelf carries the continuity of our earlier reading rooms.",
  },
  {
    id: "s2",
    kind: "highlight",
    page: "p. 34",
    tag: "Highlight",
    quote: "In the life of a man, the house thrusts aside contingencies, its councils of continuity are unceasing.",
    note: "Key passage on architecture as an anchor for sustained attention.",
  },
  {
    id: "s3",
    kind: "bookmark",
    page: "p. 34",
    tag: "Bookmark",
    note: "Chapter 1 · The Significance of the Hut",
  },
];

const SYNC_POSITIONS = [
  {
    id: "ch4",
    label: "Chapter IV · Page 142",
    pct: "43%",
    chapter: "Chapter IV · The Quality Without a Name",
    before:
      "There is a central quality which is the root criterion of life and spirit in a man, a town, a building, or a wilderness. This quality is objective and precise, but it cannot be named.",
    highlight:
      "The search which we make for this quality, in our own lives, is the central search of any person, and the crux of any individual person's story.",
    after:
      "It is the search for those moments and situations when we are most alive.",
    note: "Revisit alongside Ch. 8 on unselfconscious craft.",
  },
  {
    id: "ch7",
    label: "Chapter VII · Page 204",
    pct: "61%",
    chapter: "Chapter VII · The Timeless Way",
    before:
      "Each pattern is a three-part rule, which expresses a relation between a certain context, a problem, and a solution.",
    highlight:
      "As an element in the world, each pattern is a relationship between a certain context, a certain system of forces which occurs repeatedly in that context.",
    after: "And a certain spatial configuration which allows these forces to resolve themselves.",
    note: "Clear framing for how study notes link context to insight.",
  },
  {
    id: "ch11",
    label: "Chapter XI · Page 312",
    pct: "94%",
    chapter: "Chapter XI · The Kernel of the Way",
    before:
      "There is one timeless way of building. It is thousands of years old, and the same today as it has always been.",
    highlight:
      "The great traditional buildings of the past, the villages and tents and temples in which man feels at home, have always been made by people who were very close to the center of this way.",
    after: "It is not possible to make great buildings, or great towns, without it.",
    note: "Closing synthesis — tie back to opening chapter.",
  },
] as const;

const SHELF_BOOKS = [
  {
    id: "poetics",
    title: "The Poetics of Space",
    author: "Gaston Bachelard",
    page: "Page 34 of 242",
    pct: 14,
    highlights: 8,
    dark: true,
    ribbon: false,
  },
  {
    id: "timeless",
    title: "The Timeless Way of Building",
    author: "Christopher Alexander",
    page: "Page 142 of 330",
    pct: 43,
    highlights: 14,
    dark: false,
    ribbon: true,
  },
  {
    id: "invisible",
    title: "Invisible Cities",
    author: "Italo Calvino",
    page: "Page 168 of 168",
    pct: 100,
    highlights: 21,
    dark: true,
    ribbon: false,
  },
  {
    id: "grid",
    title: "Grid Systems in Graphic Design",
    author: "Josef Müller-Brockmann",
    page: "Page 64 of 176",
    pct: 36,
    highlights: 9,
    dark: false,
    ribbon: true,
  },
  {
    id: "systems",
    title: "Thinking in Systems",
    author: "Donella H. Meadows",
    page: "Page 91 of 218",
    pct: 42,
    highlights: 11,
    dark: true,
    ribbon: false,
  },
  {
    id: "poet",
    title: "Letters to a Young Poet",
    author: "Rainer Maria Rilke",
    page: "Page 12 of 84",
    pct: 14,
    highlights: 4,
    dark: false,
    ribbon: false,
  },
] as const;

export function HeroReadingStage() {
  const [activeKey, setActiveKey] = useState<HeroHighlightKey>("memory");
  const activeNote = HERO_NOTES[activeKey];

  return (
    <div className="relative mx-auto w-full max-w-[540px] lg:mr-0">
      {/* Crisp book page (adapts to light/dark app theme) */}
      <div className="relative rounded-[14px] border border-black/8 bg-white p-7 text-[#0d0d0d] shadow-[0_2px_4px_rgba(13,13,13,0.03),0_18px_40px_-10px_rgba(13,13,13,0.12),0_40px_80px_-20px_rgba(13,13,13,0.08)] sm:p-9 dark:border-white/10 dark:bg-[#15161a] dark:text-[#eff0f3] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.6)]">
        {/* Orange bookmark ribbon */}
        <div aria-hidden="true" className="pointer-events-none absolute top-0 right-7 sm:right-9">
          <svg viewBox="0 0 22 38" width="22" height="38" fill="none" className="block">
            <path d="M0 0H22V38L11 30L0 38V0Z" fill="#F0944F" />
          </svg>
        </div>

        {/* Running page header */}
        <div className="flex items-center justify-between pr-9 font-mono text-[11px] tracking-[0.04em] text-[#6b707b] dark:text-[#8d929d]">
          <span>CH. 04 · THE QUIET ROOM</span>
          <span>P. 114 / 280</span>
        </div>

        {/* Literary passage */}
        <div className="mt-7 space-y-5 font-serif text-[16px] leading-[1.78] text-[#17181c] sm:text-[17px] dark:text-[#dfe2e8]">
          <p>
            A room meant for sustained thought asks very little of the eye. When light enters from a
            single high aperture, shadows settle evenly along the plaster wall, and the boundary
            between page and table grows calm.
          </p>
          <p>
            <button
              type="button"
              onClick={() => setActiveKey("memory")}
              className={[
                "inline rounded-[3px] border-b-[1.5px] border-[#f0944f] px-0.5 text-left transition-colors",
                activeKey === "memory"
                  ? "bg-[#f0944f]/32 text-[#0d0d0d] dark:bg-[#f0944f]/28 dark:text-[#eff0f3]"
                  : "bg-[#f0944f]/16 text-[#0d0d0d] hover:bg-[#f0944f]/28 dark:bg-[#f0944f]/14 dark:text-[#eff0f3] dark:hover:bg-[#f0944f]/24",
              ].join(" ")}
            >
              We remember what we read not merely by the sequence of sentences, but by the physical
              stillness of the place where we paused to question them.
            </button>{" "}
            Every margin mark becomes an anchor for a future return.
          </p>
          <p>
            <button
              type="button"
              onClick={() => setActiveKey("dialogue")}
              className={[
                "inline rounded-[3px] border-b-[1.5px] border-[#f0944f] px-0.5 text-left transition-colors",
                activeKey === "dialogue"
                  ? "bg-[#f0944f]/32 text-[#0d0d0d] dark:bg-[#f0944f]/28 dark:text-[#eff0f3]"
                  : "bg-[#f0944f]/16 text-[#0d0d0d] hover:bg-[#f0944f]/28 dark:bg-[#f0944f]/14 dark:text-[#eff0f3] dark:hover:bg-[#f0944f]/24",
              ].join(" ")}
            >
              To keep a private library is to build a quiet dialogue across years — returning to an
              earlier self through the lines once underlined.
            </button>
          </p>
        </div>

        {/* Page footer */}
        <div className="mt-8 flex items-center justify-between border-t border-black/6 pt-4 text-[12px] text-[#6b707b] dark:border-white/10 dark:text-[#8d929d]">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#0d0d0d] dark:text-[#eff0f3]">
              <Bookmark className="size-3.5 fill-[#f0944f] text-[#f0944f]" aria-hidden="true" />
              Bookmarked
            </span>
            <span className="hidden sm:inline">Click a highlight to inspect its note</span>
          </div>
          <span className="font-mono text-[11px] tabular-nums">41% · 14m left</span>
        </div>
      </div>

      {/* Floating margin-note popover (dark on light, light on dark for contrast) */}
      <div className="mt-4 rounded-[12px] border border-white/10 bg-[#0d0d0d] p-4 text-[#eff0f3] shadow-[0_20px_44px_-10px_rgba(13,13,13,0.45)] sm:absolute sm:top-[44%] sm:-right-5 sm:mt-0 sm:w-[250px] dark:border-white/15 dark:bg-[#1f2128]">
        <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.06em] text-[#a6aab3] uppercase">
          <span className="inline-flex items-center gap-1.5 text-[#f0944f]">
            <span className="size-1.5 rounded-full bg-[#f0944f]" aria-hidden="true" />
            {activeNote.label}
          </span>
          <span>{activeNote.page}</span>
        </div>
        <p className="mt-2.5 text-[13px] leading-[1.55] text-[#eff0f3]">{activeNote.body}</p>
        <p className="mt-3 border-t border-white/10 pt-2.5 text-[11px] text-[#8d929d]">
          {activeNote.saved}
        </p>
      </div>
    </div>
  );
}

export function StudyWorkspaceShowcase() {
  const [tab, setTab] = useState<StudyTab>("all");
  const [items, setItems] = useState<Array<StudyItem>>(INITIAL_STUDY_ITEMS);
  const [draft, setDraft] = useState("");

  const visibleItems = items.filter((item) => {
    if (tab === "all") {
      return true;
    }
    if (tab === "highlights") {
      return item.kind === "highlight";
    }
    return item.kind === "bookmark";
  });

  function handleAddNote(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) {
      return;
    }
    setItems((prev) => [
      {
        id: `custom-${Date.now()}`,
        kind: "highlight",
        page: "p. 34",
        tag: "Margin note",
        note: trimmed,
      },
      ...prev,
    ]);
    setDraft("");
    setTab("all");
  }

  return (
    <div className="overflow-hidden rounded-[16px] border border-black/10 bg-[#0d0d0d] shadow-[0_24px_64px_-12px_rgba(13,13,13,0.22),0_8px_20px_-4px_rgba(13,13,13,0.08)] dark:border-white/12">
      {/* Window chrome */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#141518] px-4 py-3 text-[12px] text-[#a6aab3] sm:px-5">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="size-2.5 rounded-full bg-white/15" />
            <span className="size-2.5 rounded-full bg-white/15" />
            <span className="size-2.5 rounded-full bg-white/15" />
          </div>
          <span className="text-white/35">|</span>
          <span className="font-medium text-[#eff0f3]">The Poetics of Space</span>
          <span className="hidden text-[#8d929d] sm:inline">Gaston Bachelard</span>
        </div>
        <div className="flex items-center gap-2 font-mono text-[11px]">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/8 px-2.5 py-1 text-[#eff0f3]">
            <Bookmark className="size-3 fill-[#f0944f] text-[#f0944f]" aria-hidden="true" />
            Bookmarked
          </span>
          <span className="text-[#8d929d]">p. 34 / 242</span>
        </div>
      </div>

      {/* Split reading canvas + docked dark study inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_0.95fr]">
        {/* Reading page (adapts to light/dark theme) */}
        <div className="relative bg-white p-7 text-[#0d0d0d] sm:p-10 lg:p-12 dark:bg-[#17181d] dark:text-[#eff0f3]">
          <div aria-hidden="true" className="pointer-events-none absolute top-0 right-10 hidden sm:block">
            <svg viewBox="0 0 18 32" width="18" height="32" fill="none" className="block">
              <path d="M0 0H18V32L9 25L0 32V0Z" fill="#F0944F" />
            </svg>
          </div>
          <p className="font-mono text-[11px] tracking-[0.06em] text-[#6b707b] uppercase dark:text-[#8d929d]">
            Chapter 1 · From Cellar to Garret
          </p>
          <h3 className="mt-2 font-serif text-[26px] leading-[1.2] font-normal text-[#0d0d0d] sm:text-[30px] dark:text-[#eff0f3]">
            The Significance of the Hut
          </h3>
          <div className="mt-6 space-y-4 font-serif text-[16px] leading-[1.78] text-[#1e2026] dark:text-[#d5d9e2]">
            <p>
              For our house is our corner of the world. As has often been said, it is our first
              universe, a real cosmos in every sense of the word. If we look at it intimately, the
              humblest dwelling has beauty.
            </p>
            <p>
              <mark className="rounded-[3px] border-b-[1.5px] border-[#f0944f] bg-[#f0944f]/22 px-0.5 text-[#0d0d0d] [box-decoration-break:clone] dark:bg-[#f0944f]/24 dark:text-[#eff0f3]">
                An entire past comes to dwell in a new house. The old saying: &ldquo;We bring our
                lares with us&rdquo; has many variations.
              </mark>{" "}
              And the daydream deepens to the point where an immemorial domain opens up for the
              dreamer of a home beyond man&apos;s earliest memory.
            </p>
            <p>
              <mark className="rounded-[3px] border-b-[1.5px] border-[#f0944f] bg-[#f0944f]/22 px-0.5 text-[#0d0d0d] [box-decoration-break:clone] dark:bg-[#f0944f]/24 dark:text-[#eff0f3]">
                In the life of a man, the house thrusts aside contingencies, its councils of
                continuity are unceasing.
              </mark>{" "}
              Without it, man would be a dispersed being. It maintains him through the storms of the
              heavens and through those of life.
            </p>
          </div>
          <div className="mt-8 flex items-center justify-between border-t border-black/8 pt-4 font-mono text-[11px] text-[#6b707b] dark:border-white/10 dark:text-[#8d929d]">
            <span>Illustrative passage</span>
            <span>14% · Chapter 1</span>
          </div>
        </div>

        {/* Docked dark study inspector */}
        <div className="flex flex-col justify-between bg-[#0d0d0d] p-5 text-[#eff0f3] sm:p-6">
          <div>
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div className="flex items-center gap-1">
                {(
                  [
                    ["all", "All Notes"],
                    ["highlights", "Highlights"],
                    ["bookmarks", "Bookmarks"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTab(id)}
                    className={[
                      "rounded-full px-3 py-1 text-[12px] font-medium transition-colors",
                      tab === id
                        ? "bg-white text-[#0d0d0d]"
                        : "text-[#a6aab3] hover:bg-white/8 hover:text-[#eff0f3]",
                    ].join(" ")}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <span className="font-mono text-[11px] text-[#8d929d]">{visibleItems.length}</span>
            </div>

            <ul className="mt-4 space-y-3">
              {visibleItems.map((item) => (
                <li
                  key={item.id}
                  className="rounded-[10px] border border-white/10 bg-[#15161a] p-3.5 text-[13px]"
                >
                  <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.04em] text-[#8d929d]">
                    <span className="inline-flex items-center gap-1.5 text-[#f0944f]">
                      {item.kind === "bookmark" ? (
                        <Bookmark className="size-3" aria-hidden="true" />
                      ) : (
                        <Highlighter className="size-3" aria-hidden="true" />
                      )}
                      {item.tag}
                    </span>
                    <span>{item.page}</span>
                  </div>
                  {item.quote ? (
                    <p className="mt-2 border-l-2 border-[#f0944f]/60 pl-2.5 font-serif text-[12.5px] leading-[1.5] text-[#c7cbd4] italic">
                      &ldquo;{item.quote}&rdquo;
                    </p>
                  ) : null}
                  <p className="mt-2 leading-[1.5] text-[#eff0f3]">{item.note}</p>
                </li>
              ))}
            </ul>
          </div>

          <form onSubmit={handleAddNote} className="mt-5 flex items-center gap-2 border-t border-white/10 pt-4">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Try adding a sample margin note…"
              aria-label="Try adding a sample margin note"
              className="h-9 flex-1 rounded-full border border-white/12 bg-[#16171b] px-3.5 text-[13px] text-[#eff0f3] placeholder:text-[#7b808c] focus-visible:ring-2 focus-visible:ring-[#f0944f] focus-visible:outline-none"
            />
            <button
              type="submit"
              className="h-9 rounded-full bg-[#f0944f] px-4 text-[12.5px] font-medium text-[#0d0d0d] transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-[#f0944f] focus-visible:outline-none"
            >
              Add
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export function CrossDeviceShowcase() {
  const [selectedId, setSelectedId] = useState<(typeof SYNC_POSITIONS)[number]["id"]>("ch4");
  const current = SYNC_POSITIONS.find((p) => p.id === selectedId) ?? SYNC_POSITIONS[0];

  return (
    <div className="grid items-center gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-14">
      <div>
        <p className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[0.06em] text-muted-foreground uppercase">
          <span className="size-1.5 rounded-full bg-brand-accent" aria-hidden="true" />
          Across devices
        </p>
        <h2 className="mt-3 font-serif text-[34px] leading-[1.12] font-normal tracking-[-0.02em] sm:text-[42px]">
          Leave off at your desk. Resume on the train.
        </h2>
        <p className="mt-5 text-[16px] leading-[1.65] text-muted-foreground">
          Your saved place, highlights, and margin notes follow your account while online. When
          another device is further ahead, Readshelf asks before jumping.
        </p>

        <div className="mt-8 space-y-2">
          <p className="font-mono text-[11px] tracking-[0.05em] text-muted-foreground uppercase">
            Preview a saved position
          </p>
          {SYNC_POSITIONS.map((pos) => {
            const active = pos.id === current.id;
            return (
              <button
                key={pos.id}
                type="button"
                onClick={() => setSelectedId(pos.id)}
                className={[
                  "flex w-full items-center justify-between rounded-[10px] px-4 py-3 text-left text-[14px] transition-colors",
                  active
                    ? "bg-foreground text-background font-medium"
                    : "bg-card text-foreground border border-border hover:bg-muted",
                ].join(" ")}
              >
                <span>{pos.label}</span>
                <span
                  className={[
                    "font-mono text-[12px] tabular-nums",
                    active ? "text-brand-accent" : "text-muted-foreground",
                  ].join(" ")}
                >
                  {pos.pct}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Overlapping desktop + phone frames */}
      <div className="relative pb-6 sm:pr-12">
        {/* Desktop card */}
        <div className="rounded-[14px] border border-black/8 bg-white p-6 text-[#0d0d0d] shadow-[0_18px_40px_-12px_rgba(13,13,13,0.12)] sm:p-8 dark:border-white/10 dark:bg-[#15161a] dark:text-[#eff0f3]">
          <div className="flex items-center justify-between border-b border-black/6 pb-3 font-mono text-[11px] text-[#6b707b] dark:border-white/10 dark:text-[#8d929d]">
            <span className="inline-flex items-center gap-1.5 text-[#0d0d0d] dark:text-[#eff0f3]">
              <Laptop className="size-3.5" aria-hidden="true" />
              Desktop browser
            </span>
            <span>{current.pct}</span>
          </div>
          <p className="mt-5 font-mono text-[10px] tracking-[0.06em] text-[#6b707b] uppercase dark:text-[#8d929d]">
            {current.chapter}
          </p>
          <p className="mt-3 font-serif text-[15px] leading-[1.75] text-[#22242a] dark:text-[#d5d9e2]">
            {current.before}
          </p>
          <p className="mt-3 rounded-[4px] border-l-2 border-[#f0944f] bg-[#f0944f]/14 py-2 pr-3 pl-3 font-serif text-[15px] leading-[1.7] text-[#0d0d0d] dark:bg-[#f0944f]/18 dark:text-[#eff0f3]">
            {current.highlight}
          </p>
          <p className="mt-3 font-serif text-[15px] leading-[1.75] text-[#6b707b] dark:text-[#8d929d]">
            {current.after}
          </p>
        </div>

        {/* Mobile phone frame overlapping bottom-right */}
        <div className="mt-5 rounded-[24px] border-[5px] border-[#0d0d0d] bg-white p-4 text-[#0d0d0d] shadow-[0_28px_60px_-12px_rgba(13,13,13,0.34)] sm:absolute sm:right-0 sm:bottom-0 sm:mt-0 sm:w-[244px] dark:border-[#2a2c33] dark:bg-[#1a1c22] dark:text-[#eff0f3]">
          <div className="flex items-center justify-between border-b border-black/8 pb-2.5 text-[11px] dark:border-white/10">
            <span className="inline-flex items-center gap-1 font-medium text-[#0d0d0d] dark:text-[#eff0f3]">
              <Smartphone className="size-3" aria-hidden="true" />
              Mobile scroll
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#0d0d0d] px-2 py-0.5 font-mono text-[10px] text-[#eff0f3] dark:bg-white/12">
              <Check className="size-2.5 text-[#f0944f]" aria-hidden="true" />
              Saved
            </span>
          </div>
          <p className="mt-3 font-serif text-[13px] leading-[1.6] text-[#0d0d0d] dark:text-[#eff0f3]">
            <mark className="rounded-[2px] bg-[#f0944f]/28 px-0.5 text-[#0d0d0d] [box-decoration-break:clone] dark:bg-[#f0944f]/24 dark:text-[#eff0f3]">
              {current.highlight}
            </mark>
          </p>
          <div className="mt-3 rounded-[8px] bg-[#0d0d0d] p-2.5 text-[11.5px] leading-[1.45] text-[#eff0f3] dark:bg-black/50">
            <span className="inline-flex items-center gap-1 font-mono text-[9.5px] text-[#f0944f] uppercase">
              <StickyNote className="size-2.5" aria-hidden="true" />
              Margin note
            </span>
            <p className="mt-1">{current.note}</p>
          </div>
          <div className="mt-3 flex items-center justify-between font-mono text-[10px] text-[#6b707b] dark:text-[#8d929d]">
            <span>{current.label.split("·")[0]?.trim()}</span>
            <span>{current.pct}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PrivateShelfShowcase() {
  const [selectedId, setSelectedId] = useState<(typeof SHELF_BOOKS)[number]["id"]>("timeless");
  const selected = SHELF_BOOKS.find((b) => b.id === selectedId) ?? SHELF_BOOKS[1];

  return (
    <div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {SHELF_BOOKS.map((book) => {
          const isSelected = book.id === selected.id;
          return (
            <button
              key={book.id}
              type="button"
              onClick={() => setSelectedId(book.id)}
              className={[
                "group relative flex aspect-[2/3] flex-col justify-between rounded-[6px] p-4 text-left transition-transform duration-200 hover:-translate-y-1.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                book.dark
                  ? "bg-[#111215] text-[#eff0f3] shadow-[-3px_0_0_rgba(255,255,255,0.08)_inset,0_14px_28px_-10px_rgba(13,13,13,0.28)]"
                  : "bg-white text-[#0d0d0d] shadow-[-3px_0_0_rgba(13,13,13,0.1)_inset,0_14px_28px_-10px_rgba(13,13,13,0.14)]",
                isSelected ? "-translate-y-1.5 ring-2 ring-[#f0944f] ring-offset-2 ring-offset-background" : "",
              ].join(" ")}
            >
              {book.ribbon ? (
                <span
                  aria-hidden="true"
                  className="absolute top-0 right-3.5 h-5 w-2.5 rounded-b-[1px] bg-[#f0944f]"
                />
              ) : null}
              <div>
                <p
                  className={[
                    "font-mono text-[10px] tracking-[0.04em] uppercase",
                    book.dark ? "text-[#8d929d]" : "text-[#6b707b]",
                  ].join(" ")}
                >
                  {book.author.split(" ").at(-1)}
                </p>
                <p className="mt-2 font-serif text-[15px] leading-[1.25] font-normal">
                  {book.title}
                </p>
              </div>
              <div>
                <div
                  className={[
                    "h-1 w-full overflow-hidden rounded-full",
                    book.dark ? "bg-white/12" : "bg-black/8",
                  ].join(" ")}
                >
                  <div
                    className="h-full rounded-full bg-[#f0944f]"
                    style={{ width: `${book.pct}%` }}
                  />
                </div>
                <p
                  className={[
                    "mt-2 font-mono text-[10px] tabular-nums",
                    book.dark ? "text-[#8d929d]" : "text-[#6b707b]",
                  ].join(" ")}
                >
                  {book.pct}%
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected book status bar */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-[12px] border border-border bg-card px-5 py-3.5 text-[14px]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="size-2 rounded-full bg-brand-accent" aria-hidden="true" />
          <span className="font-medium text-foreground">{selected.title}</span>
          <span className="text-muted-foreground">·</span>
          <span className="text-muted-foreground">{selected.page}</span>
          <span className="text-muted-foreground">·</span>
          <span className="text-muted-foreground">{selected.highlights} highlights</span>
        </div>
        <Link
          href="/sign-up"
          className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-foreground underline-offset-4 hover:underline"
        >
          Start your own shelf
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
