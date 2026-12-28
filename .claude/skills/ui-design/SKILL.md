---
name: ui-design
description: House design system for Readshelf (apps/web). Use before creating or changing any page, component, copy, color, font, spacing, icon, or motion in apps/web — and when reviewing UI for "AI slop".
---

# Readshelf — UI design rules

The product is a **quiet personal library and reading room**: calm, paper-like, typographic. Content (books, titles, the reader) carries the personality; chrome stays out of the way. Reader screens stay calm (D079).

**Round 5 identity (D111)** supersedes the D104 orange `#F0944F` palette and D105 Literata/Source Sans 3 interface fonts. Use the `r5-*` tokens in `apps/web/src/app/globals.css`; never hardcode colors.

## Stack (don't swap without a decision in docs/DECISIONS.md)

- Next.js App Router + Tailwind v4 + **shadcn/ui** (components live in `apps/web/src/components/ui`, owned by us)
- Icons: **lucide-react** only — one set, 16px (`size-4`), default stroke, colored by text role
- Toasts: **sonner** via shadcn
- **Aceternity UI**: only for marketing/showcase moments, never inside the reader or app chrome
- Every new open-source component/library → add a row to `CREDITS.md` (name, link, license, where used)

## Tokens (Round 5 — D111; values from `globals.css`)

Neutral paper/ink surfaces with one ink-blue accent. Each token is a CSS variable (`--color-r5-*`); light value first, `.dark` value second.

| Token | Light | Dark | Role |
|---|---|---|---|
| `r5-bg` | `#f6f6f3` | `#0b0b0d` | App background |
| `r5-surface` | `#ffffff` | `#141417` | Cards, panels |
| `r5-raised` | `#ffffff` | `#202026` | Popovers, menus |
| `r5-muted` | `#eeeeea` | `#1c1c20` | Tracks, quiet fills |
| `r5-border` | `#e4e4df` | `#2a2a30` | Hairlines |
| `r5-border-strong` | `#cfcfc8` | `#3a3a42` | Inputs, stronger edges |
| `r5-fg` | `#17171a` | `#f3f3f5` | Primary text |
| `r5-fg-muted` | `#696970` | `#a3a3ad` | Secondary text |
| `r5-fg-subtle` | `#8e8e95` | `#76767f` | Tertiary text |
| `r5-accent` | `#3451d1` | `#8fa3ff` | Ink-blue accent, primary action |
| `r5-accent-hover` | `#2a43b5` | `#a9b9ff` | Accent hover |
| `r5-on-accent` | `#ffffff` | `#0b0b0d` | Text on accent |
| `r5-accent-soft` | `#eceffc` | `#1e2340` | Selected/soft accent fill |
| `r5-accent-ink` | `#2a40a6` | `#c3cdff` | Accent text on soft fill |
| `r5-success` / `-soft` | `#1d7a4e` / `#e6f3eb` | `#6bd19c` / `#16291f` | Success |
| `r5-warning` / `-soft` | `#9a5b00` / `#fbf0dc` | `#f2b35b` / `#2e2211` | Warning |
| `r5-danger` / `-soft` | `#c0362c` / `#fbe9e7` | `#ff8a80` / `#33171a` | Destructive/error |
| `r5-nav-bg` | `#17171a` | `#25252c` | Ink pill nav / mobile dock |
| `r5-cover-blank` / `-ink` | `#e8e5dd` / `#2b2b30` | `#24242a` / `#e4e4e9` | Blank typographic cover |

- **Reader page themes:** paper `#ffffff` / ink `#1c1c1e`; sepia `#f5ecd9` / ink `#3b2f22`; night `#16161a` / ink `#d9d9de` (`r5-page-*`). Book theme and app theme are separate.
- **Highlights/dots:** `r5-hl-yellow|green|blue|pink` (translucent) and `r5-dot-*` for annotation colors. `r5-focus` for focus rings; `r5-scrim` for overlays.
- **Primary action:** `r5-accent` with `r5-on-accent` text. Use accent sparingly: selected states, links, progress, focus.
- **Links & focus:** underlined accent/ink text on light surfaces; visible `r5-focus` ring in both themes.
- **Auth book:** white pages intentionally stay light even on a dark app background; scope text/border/focus tokens to the book (D105 stays).
- **Danger:** `r5-danger` only for destructive actions and errors.
- **Radius:** `r5-sm` 6px, `r5-md` 8px (default `--radius`), `r5-lg` 12px, `r5-xl` 16px, `r5-pill` 999px. Hairline borders over shadows; `shadow-r5-control` / `shadow-r5-raised` only where needed.
- **Spacing/type:** 4px grid (`r5-1`…`r5-16`); type scale `r5-xs` 12, `sm` 13, `base` 14, `md` 16, `lg` 20, `xl` 28 (page H1), `2xl` 40, `3xl` 60. Page H1: 28px/600, tracking -0.025em.
- **Fonts (D111; `layout.tsx`):** `font-sans` = **Geist** for all interface text; `font-serif` = **Literata** for book titles, typographic covers, reading text and rare editorial moments; `font-mono` = **Geist Mono** for page numbers, running heads, keyboard hints (`kbd`), webhook secrets.

## Shell (Round 5)

- **Desktop:** 64px top bar with brand left, a centred ink pill nav (Home, Library, Highlights, Analytics, Settings — active pill uses `r5-nav-active`/`r5-nav-active-ink`), and a right cluster (search, theme toggle, avatar). Main content sits in a surface panel below.
- **Search:** exactly one search box, in the top bar; `Ctrl K` / `⌘K` focuses it. It is section-scoped: Library filters books, Highlights filters highlights and notes, Settings filters settings sections. No second search box on the Library page (D113). On mobile the same search sits at the top of each searchable page.
- **Mobile:** no top app bar on tab screens; large in-page H1, content padded 96px at the bottom for a floating ink dock (Home, Library, Highlights, Analytics, Settings; icon above an 11px name on phones). Primary actions live in page content, not the dock.
- **Mobile sub-pages:** settings sections (and other sub-screens) use a 52px back bar (chevron back, centred title, actions slot) and hide the dock. Menus and dialogs become bottom sheets (16px top radius, grabber, scrim).
- **Signed-out pages:** own light header (brand, theme toggle, Sign in, Start your shelf); no top bar or dock.
- **Auth:** open-book spread stays (left page info, right page action; mobile one page).

## Components

- **Book covers:** typographic covers by default — title (Literata) and author on a tinted block, via `components/library/book-cover.tsx`. Show an extracted or uploaded cover image only when the book has one (`hasCover`); an uploaded cover replaces the extracted one, and removing it returns the typographic cover (D112). Public showcase keeps typographic covers.
- **Selected states:** segmented controls, tabs, toggles use `SELECTED_CONTROL` from `apps/web/src/lib/selected-control.ts`: `bg-r5-accent-soft text-r5-accent-ink` with a 1px accent inset ring (`inset-ring-r5-accent`) — no layout shift.
- **Error buttons:** say **"Try again"** (not "Retry" or "Oops"), paired with a plain explanation of what happened and what to do next.
- **Bottom sheets on mobile:** actions menus and dialogs present as bottom sheets; full-width `lg` buttons in the sheet footer.
- **Progress:** `r5-accent` on an `r5-muted` track, pill radius.
- **Status:** soft-tinted pills (`r5-success-soft` + `r5-success`, etc.), 12px medium.

## Do

- 4px spacing grid; equal things get equal sizes; tighter spacing inside groups than between them
- Sentence case everywhere; weights 400–600 (600 for headings/active; 500 default emphasis)
- Specific copy built from real facts ("3 books · 41 MB of 250 MB"), plain verbs ("Upload book", "Delete")
- Errors say what happened and what to do next; never "Oops"
- Landing hero: asymmetric split — copy + one primary + one secondary action on one side, a product preview on the other
- One "rich moment" per screen at most (e.g. the typographic book covers)
- Motion: 150–180ms (`--duration-r5-fast`/`--duration-r5-base`) on color/opacity/transform with `--ease-r5`; respect `prefers-reduced-motion`. Landing page only: one-time scroll-in animations may be longer (D115)
- Every async UI: loading, empty, and error states; buttons disable while a request is in flight (D065)
- Accessibility: labels on inputs, visible focus rings, 4.5:1 contrast, keyboard reachable dialogs/menus

## Don't (AI-slop tells)

- Purple/indigo/blue gradients, gradient text, glows, colored shadows, blobs, orbs, glassmorphism
- Emoji as icons or decoration; "New ✨" badges; pulsing or looping animations; hover scale; `transition-all`
- Uppercase tracked micro-labels; heavy (700+) headings; italic for emphasis
- Exclamation marks, greetings ("Welcome back! 👋"), hype words ("supercharge", "unlock", "seamless", "effortless")
- Centering everything in a narrow column by default; identical card grids with icon + title + blurb ×3
- One-off spacing like `mt-[13px]`; random colors outside the `r5-*` tokens; hardcoded orange or old D104 hexes
- Decorative stat cards with sparklines; fake testimonials or invented numbers

## Before you finish a UI change

1. Check light **and** dark mode
2. Check 375px mobile width
3. Run `npm run lint -w web` and `npm run typecheck -w web`
4. Update `CREDITS.md` if you added a component or library
