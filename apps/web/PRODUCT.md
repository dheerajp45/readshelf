# Readshelf product context

<!-- impeccable:product-schema 1 -->

## Platform

web

## Source of Truth

This record captures durable context for the Readshelf web app. Repository-wide product and
architecture decisions live in [DECISIONS.md](../../docs/DECISIONS.md); delivery and verification
state live in [PROGRESS.md](../../docs/PROGRESS.md) and [STATUS.md](../../docs/STATUS.md).
Consult those documents before implementation. This file does not replace the project rules
or establish a second feature roadmap.

## Users

- Individual readers managing their own PDF and EPUB books across devices.
- Students and researchers reading closely, highlighting passages, bookmarking locations, and taking notes.
- Developers connecting their own reading activity to external tools through webhooks.

The owner confirmed on 2026-12-10 that **reading and studying have equal priority**. Comfortable,
uninterrupted reading and frequent annotation are both core workflows. Neither should become
an afterthought on mobile or tablet. Integrations remain secondary to these workflows.

## Product Purpose

Readshelf is a place to read your books and keep your place across devices. It brings private book
ownership, browser reading, annotations, and saved reading activity into one personal library.
Public messaging leads with books and cross-device continuity, not PDF/EPUB terminology. Success
means a person can find and open a book, read or study it
comfortably, retain their notes, and resume on another device without losing their place.

## Positioning

A private personal library for books the user owns, with PDF and EPUB readers, reading activity,
and webhook integrations. Public shelves are optional. Readshelf is not a bookstore, a public
file-sharing service, or a social network. Do not claim competitive superiority without evidence.

## Operating Context

- Responsive browser use on phones, tablets in portrait and landscape, and desktop computers.
- An installable PWA shell; native mobile apps are deferred and no separate desktop app is planned.
- Google sign-in or explicit sign-up with terms acceptance, then upload, library, reader, and saved activity.
- People alternate between continuous reading, skimming, close study, and returning to notes.
- Reading outside the app can be logged manually; this is distinct from reading in the app without a network.
- India is the primary launch country, with international visitors possible. Development is solo and free-tier aware.
- Existing development command: `npm run dev` at the repository root starts web on port 3000 and API on port 4000.

## Capabilities and Constraints

- Authentication (Google for new accounts, password sign-in for accounts that have one) uses the existing Better Auth setup. Preserve server-checked terms acceptance
  and verified-email requirements (D103).
- Users upload, organize, read, download, and delete their own PDF/EPUB files. Files remain private;
  every user-data query is owner-scoped and file access uses authorized, short-lived URLs.
- PDF uses fixed pages, page navigation, and zoom/fit controls. EPUB reflows and supports reading
  typography and theme controls. Do not promise PDF reflow or treat EPUB progress as fixed page numbers.
- Preserve highlights, notes, bookmarks, reading sessions, manual logs, and saved-position restoration.
- Preserve Read/Skim behavior, explicit Save progress, current versus furthest progress, and
  cross-device conflict handling (D017, D020, D050, D091, D092, D102).
- App theme and book theme are separate. PDF dark rendering has limitations; EPUB can restyle text.
- Sync is online-first. The PWA does not provide offline book caching in V1.
- Webhook subscriptions and delivery history exist. Personal API keys remain deferred (D098).
- Showcase is off by default, and each displayed book requires opt-in. It exposes book metadata,
  typographic covers, and progress; highlights and notes remain private (D006, D095).
- Catalog work remains deferred. Do not advertise a usable catalog before it exists.
- Preserve upload limits, copyright acknowledgements, legal/reporting pages, and account deletion safeguards.
- Keep the existing Next.js/React, Tailwind, shadcn/ui, PDF.js, epub.js, and Express architecture.
  Browser API calls stay on the web origin under `/api/*` (D080).
- OCR, text-to-speech, AI summaries, social features, and native apps are outside the current V1 scope.

## Brand Commitments

- Product name: **Readshelf**.
- The Round 5 palette and typography (D111, 2026-12-24) supersede the earlier D104 orange and
  D105 interface fonts:
  - **Ink-blue accent `#3451D1`** (dark `#8FA3FF`) — the single brand accent, used sparingly for
    selected states, links, progress, and primary actions.
  - **Paper `#F6F6F3`** — the light foundation; **near-black `#0B0B0D`** — the dark foundation and
    light-mode primary ink.
  - **Geist** for interface text, **Geist Mono** for numbers and keyboard hints, **Literata** for
    book titles and reading.
  These are implemented as the `r5-*` tokens in `src/app/globals.css`. Preserve accessible contrast
  and never hardcode the old orange. Book reading themes (paper, sepia, night) remain separate from
  the app's palette. See `.claude/skills/ui-design/SKILL.md` for the full design system.
- Voice is calm, direct, specific, and free of exaggerated claims. Book content carries the personality.
- Preserve the book-inspired identity without letting decoration obstruct reading or studying.
- Sign-in and sign-up use an open-book spread: information on the left page, the Google
  authentication action on the right. Mobile becomes one readable page. The book stays light
  in dark app theme. Preserve explicit signup consent (D103).
- Lead public and auth copy with reading books, keeping notes, and continuing across devices.
  Mention file formats only when they help with upload compatibility or format-specific controls.
- User-requested acquisition work includes useful SEO content and public feature pages. Avoid thin,
  repetitive keyword pages, invented product claims, testimonials, or metrics.

## Evidence on Hand

- [Project overview](../../docs/PROJECT_OVERVIEW.md), [decisions](../../docs/DECISIONS.md),
  [API documentation](../../docs/API.md), and [verification history](../../docs/STATUS.md).
- Existing routes under `src/app`: landing `/`, sign-in, sign-up, library, settings,
  `/read/[id]`, `/u/[username]`, terms, privacy, report, and a not-found screen.
- Existing reader components under `src/components/reader` and app styles in `src/app/globals.css`.
- Existing PWA icons under `public/icons`; attribution is tracked in [CREDITS.md](../../CREDITS.md).
- This initialization did not reverify runtime behavior. Historical test results are not new verification.
- No search-volume research, customer testimonials, adoption metrics, or performance comparisons
  were supplied for the redesign. Do not invent evidence to populate marketing content.

## Product Principles

1. Give reading and studying equal priority while keeping each workflow easy to enter and leave.
2. Protect the user's books, annotations, and place before adding visual embellishment.
3. Adapt every core workflow to phones, tablets, and desktop; shrinking a desktop layout is insufficient.
4. Make PDF and EPUB behavior truthful to their formats and keep save/sync status understandable.
5. Explain real capabilities clearly; keep optional developer tools and public sharing deliberate.

## Accessibility & Inclusion

- Target WCAG AA contrast, labeled controls, visible keyboard focus, announced errors, and accessible dialogs.
- Support touch and keyboard interaction, reduced motion, readable text, and light/dark app themes.
- Check 375px mobile width, tablet portrait/landscape, and desktop for every changed surface.
- Reader navigation and annotation access must remain usable without hover; touch controls must be comfortable.
- Include loading, empty, error, and in-flight states without relying only on color or transient messages.

## Open Decisions

- Public SEO feature-page routes and keyword targets need validation before implementation. Prioritize
  book libraries, reading across devices, reading notes, and webhooks. The previously proposed
  PDF/EPUB acquisition pages are not the default under the owner's revised positioning. The landing page is `/`.
- Separate settings routes are proposed, not implemented. Public showcase search indexing needs an
  explicit privacy decision.
- The owner confirmed on 2026-12-10: open annotations beside the book on demand and keep the panel
  open while studying on desktop/wide tablets; mobile defaults to vertical scrolling, with page turning
  available. Exact component geometry remains subject to implementation review.
- Deployment readiness and owner setup remain tracked in the repository docs; initialization does not deploy.

## Design Handoff

See [DESIGN_PLAN.md](../../docs/DESIGN_PLAN.md) for the detailed, agent-readable plan: auth composition
and copy, responsive behavior, reader requirements, page inventory, implementation slices, and acceptance
checks. [Review mockups](../../docs/design/mockups.html) and PNGs are proposed visuals, not implemented
screens. The next implementation slice is the shared foundation plus the auth book spread.
