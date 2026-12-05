---
name: ui-design
description: House design system for Readshelf (apps/web). Use before creating or changing any page, component, copy, color, font, spacing, icon, or motion in apps/web — and when reviewing UI for "AI slop".
---

# Readshelf — UI design rules

The product is a **quiet personal library and reading room**: calm, paper-like, typographic. Content (books,
titles, the reader) carries the personality; chrome stays out of the way. Reader screens stay calm (D079).

## Stack (don't swap without a decision in docs/DECISIONS.md)

- Next.js App Router + Tailwind v4 + **shadcn/ui** (components live in `apps/web/src/components/ui`, owned by us)
- Icons: **lucide-react** only — one set, 16px (`size-4`), default stroke, colored by text role
- Toasts: **sonner** via shadcn
- **Aceternity UI**: only for marketing/showcase moments, never inside the reader or app chrome
- Every new open-source component/library → add a row to `CREDITS.md` (name, link, license, where used)

## Tokens (see `apps/web/src/app/globals.css`)

- **Neutrals:** one warm "paper" ramp (`--background`, `--card`, `--muted`, `--border`) — no pure white, no cool grays
- **Text roles:** `foreground` (ink), `muted-foreground` (secondary), and the accent for links only
- **Accent:** one deep library green (`--primary`). Use it rarely: primary button, focus ring, links, the progress bar
- **Danger:** `--destructive` only for destructive actions
- **Radius:** small (`--radius` ≈ 6px); nest radii (inner = outer − padding); hairline borders over shadows
- **Fonts:** `font-serif` = Literata (book titles, page headings); `font-sans` = Source Sans 3 (UI)

## Do

- 4px spacing grid; equal things get equal sizes; tighter spacing inside groups than between them
- Sentence case everywhere; weights 400–500 (600 only for rare emphasis)
- Specific copy built from real facts ("3 books · 41 MB of 250 MB"), plain verbs ("Upload book", "Delete")
- Errors say what happened and what to do next; never "Oops"
- App layout: sidebar 240–260px + fluid content on desktop; top bar on mobile
- Landing hero: asymmetric split — copy + one primary + one secondary action on one side, a product preview on the other
- One "rich moment" per screen at most (e.g. the typographic book covers)
- Motion: 150–200ms on color/opacity/transform with one easing; respect `prefers-reduced-motion`
- Every async UI: loading, empty, and error states; buttons disable while a request is in flight (D065)
- Accessibility: labels on inputs, visible focus rings, 4.5:1 contrast, keyboard reachable dialogs/menus

## Don't (AI-slop tells)

- Purple/indigo/blue gradients, gradient text, glows, colored shadows, blobs, orbs, glassmorphism
- Emoji as icons or decoration; "New ✨" badges; pulsing or looping animations; hover scale; `transition-all`
- Uppercase tracked micro-labels; heavy (700+) headings; italic for emphasis
- Exclamation marks, greetings ("Welcome back! 👋"), hype words ("supercharge", "unlock", "seamless", "effortless")
- Centering everything in a narrow column by default; identical card grids with icon + title + blurb ×3
- One-off spacing like `mt-[13px]`; random colors outside the tokens
- Decorative stat cards with sparklines; fake testimonials or invented numbers

## Before you finish a UI change

1. Check light **and** dark mode
2. Check 375px mobile width
3. Run `npm run lint -w web` and `npm run typecheck -w web`
4. Update `CREDITS.md` if you added a component or library
