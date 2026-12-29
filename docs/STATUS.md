# Project status

**Purpose:** what is built, what is checked, and what is still open. Never write secret values here.
**Related:** [PROGRESS.md](PROGRESS.md) = next step · [DECISIONS.md](DECISIONS.md) = why · [STATUS_HISTORY.md](STATUS_HISTORY.md) = older notes.

_Last updated: 2026-12-27_

## 1. What is built

Everything in milestones 1–7, the Round 5 design (D111–D116) and the audit fixes (D117–D122). Deployed to Vercel and Render on 2026-12-25. The shared secret matches on both (checked 2026-12-25).

### Audit fixes (2026-12-25)

- **Server:** answers only the web app (`services/client-ip.ts`), small sign-in bodies, one session check per request, real sessions in Settings, safe retries (`services/idempotency.ts`), locked progress saves, fast activity totals, limits, clean-up of old rows (`jobs/cleanup.ts`), security log. `routes/books.ts` is now `routes/books/*`.
- **Uploads:** copied before checking (`services/uploads.ts`), can be cancelled and retried; books are read in a worker thread (`services/extract/`).
- **Webhooks:** on by default (owner, 2026-12-25); stricter addresses, retries over a day, two secrets during a change.
- **Reader:** split from one 2,100-line file into `reader-*` files and hooks. Your place is saved on leaving, kept in the browser until the server confirms it (`reader-save-queue.ts`), and never overwrites a newer place. Deletes can be undone for 8 seconds. Only the PDF or EPUB engine loads.
- **EPUB:** every chapter is rebuilt from an allowlist inside a frame with its own strict policy (`epub-safety.ts`). Taps, keys and highlighting work in Safari's engine.
- **PDF:** canvas memory is capped (`pdf-canvas.ts`). Decoders and fonts for scanned and CJK PDFs are copied to `public/pdfjs/` by `scripts/copy-pdf-assets.mjs`, so start with `npm run dev`, not `npx next dev`.
- **Web:** security headers (`security-headers.ts`), no service-worker interception, smaller fonts, the library loads in steps, outage and signed-out states are different things.

### Phone reader fixes (2026-12-26, owner's UX review, merged as PR #25)

- One tools sheet on phones, in three groups (Find your way, View, This place); the top **⋯** menu is hidden there and Save stays in the top bar only.
- Annotations is a full-width bottom sheet with three equal, fully labelled tabs.
- Display is a low sheet over a clear overlay, zoom first, so the page shows each change; keyboard tips are hidden on touch screens.
- PDFs: pinch to zoom the book (not the screen), a zoom button in the reading bar, and a plainer note on fixed pages.
- Contents marks and scrolls to the chapter you're inside; PDFs with printed page numbers show both ("Page 195 · printed 176").
- Not done: margin cropping (later).

### Search pages and link previews (D130, 2026-12-29, branch `feat/seo-pages`)

- New public pages `/features`, `/epub-reader`, `/pdf-reader` with a shared signed-out header and footer (`components/marketing/`). Questions sections on the reader pages.
- Every public page has a 1200×630 link-preview image (`opengraph-image.tsx`, drawn by `lib/og-image.tsx` with Geist and Literata woff files in `app/fonts/og/`). X uses the large card.
- Structured data (`lib/site.ts`): Organization, WebSite, WebApplication; WebPage, breadcrumb and FAQPage on the new pages. Sitemap and robots list the new pages; `/u/*` stays noindex.
- Sign-in and sign-up have their own descriptions. The landing page no longer says "New accounts use Google".
- Tests: `e2e/seo.spec.ts`.

### Reading pack D123–D129 (2026-12-27, merged as PR #26)

- Six features built in parallel and merged together. **Two migrations to apply before deploying:** `20261227000000_d123_highlight_review` and `20261227010000_d129_yearly_goal` (`npm run db:deploy -w api`).
- Open in book from Home or Highlights now offers "Back to page N" (D123 with D126).

### Back to where I was (D126, 2026-12-27)

- After a big jump the reader offers "Back to page N" (EPUB: chapter or %) and auto-save pauses; the top bar says "Saving paused". Rules in [FLOWS.md](FLOWS.md); code in `reader-return-point.ts`, `reader-return-button.tsx`, `use-return-point.ts`.

### Daily review and Highlights page (D123 and D125, 2026-12-27)

- Home shows **Today's highlights**, one card at a time (`home/today-highlights.tsx`). The server picks (`services/daily-review.ts`).
- New **Highlights** page in the menu, with search, filters, favourite, copy and "Open in book" (`/read/:id?highlight=:id`). The phone dock now has five items, with the icon above the name.
- **Needs the migration** `20261227000000_d123_highlight_review` before deploying: `npm run db:deploy -w api`. Without it, every page that reads books or highlights fails.

### Yearly reading goal (D129, 2026-12-27)

- Home shows the goal under This week, or a "Set a yearly goal" link (`home/goal-card.tsx`, `goal/goal-dialog.tsx`); Settings → Analytics has it too. Maths in `services/reading-goal.ts`, the finish day in `services/book-finish.ts`.
- **Needs the migration** `20261227010000_d129_yearly_goal` before deploying: `npm run db:deploy -w api`. Without it, every page that reads books fails. Finish days of already finished books are a best guess (last progress save).
- Checked with a throwaway local Postgres and Chromium. Not checked: real phones, a screen reader, Firefox, Safari's engine.

### Easier-to-read fonts (D128, 2026-12-27)

- Display panel → Font now has five choices, each named in its own typeface: Publisher, Literata, Sans, **Easy read** (Atkinson Hyperlegible Next) and **Dyslexia friendly** (OpenDyslexic). Files: `public/fonts/` (Latin, regular + bold woff2, OFL text beside them), `reader-fonts.css`, `reader-font-choices.tsx`.
- The faces are copied into each chapter frame (`readerFontCss`); the page waits briefly for a new face before re-measuring (`waitForFontFace`). CSP unchanged (`font-src 'self'`). Old saved fonts keep working; unknown names fall back to Literata. PDF unaffected.
- **No "Text width" control added:** Margins already sets the line length (narrow ≈ 808px, medium ≈ 676px, wide ≈ 516px of text in Scroll mode).
- Checks: web unit tests, typecheck, lint, `e2e/reader-fonts.spec.ts` + `reader.spec.ts` + `security-headers.spec.ts` (Chromium) pass. Not checked: Firefox/WebKit, a real phone, a screen reader.

### Reader keyboard shortcuts (D127, 2026-12-27)

- Desktop keys: **H** highlight the selection in the last colour used, **N** note on the selection (or on an open highlight), **B** bookmark, **/** search in the book, **?** the shortcut list. Each calls the same action as its button, so toasts and repeat protection match.
- Paused while typing (note, search, page field), with Ctrl/⌘/Alt held, on key repeat, and while a dialog, menu or the Display panel is open. Nothing selected → a short hint instead.
- The list also opens from the Display panel ("All keyboard shortcuts", hidden on touch screens). Code: `reader-shortcuts.ts`, `hooks/use-reader-shortcuts.ts`, `reader-shortcuts-dialog.tsx`; tests: `tests/reader-shortcuts.test.ts`, `e2e/reader-shortcuts.spec.ts`.

### Export highlights and notes (D124, 2026-12-27)

- A book's library menu and the reader's Annotations panel: Copy as Markdown, Download Markdown, Download CSV. Settings → **Export**: the same for every book.
- Server: `routes/export.ts` + `services/export.ts`; 30 a minute. EPUB places read "Chapter N" (chapter titles and printed page labels aren't stored).
- Exporting first sends any delete still in its Undo time, so removed items are never in the file.
- Checked on this PC: typecheck, lint, production build, 397 of 397 API tests with a throwaway Postgres, 248 web tests, the export, reader, library and Settings specs in Chromium. Not checked: a real iPhone or Android phone, Safari, Firefox, opening the files in Obsidian, Notion or Excel.

**Known limits of the security headers:** `script-src` allows inline scripts, because prerendered pages can't carry a per-request code. It still blocks scripts from other sites. Chapters have their own policy that allows no scripts at all.

## 2. Checks

Run on 2026-12-25 against the production build, on a Windows PC.

| Check | Result |
|---|---|
| Typecheck, lint, production build | Pass |
| API tests, with a real local Postgres | 379 of 379 |
| Web unit tests | 245 of 245 |
| Playwright, Chromium | 136 of 136 (2 after correcting the test itself) |
| Playwright, Firefox | 134 of 134, 2 skipped (they need Chromium's touch input; 3 after correcting the test) |
| Playwright, WebKit (Safari's engine) | 134 of 134, the same 2 not run (1 passed on its own after a timeout) |
| Real web build + real API build together | Sign-in cookie, sessions, settings, shared secret, origin check |
| Upload through the built API with stand-in storage | PDF and EPUB added, harmful EPUB refused |

**Not checked:** a real iPhone or Android phone, real Google sign-in, real storage (including its copy command), Vercel, Render, a screen reader.

## 3. Infrastructure and accounts (set up)

| What | Details |
|---|---|
| Neon project | `book-reading`, region **aws-ap-southeast-1 (Singapore)**. Org/project IDs live in the gitignored `.neon` file |
| Neon branch in use | `production` (used for development for now — D100; D099 planned separate `dev`/`test` branches) |
| Postgres | database `neondb`; app uses the **pooled** URL, migrations use the direct URL |
| Object storage | bucket **`books`**, **private**, declared in `neon.ts`; CORS allows `http://localhost:3000` |
| `neon.ts` | declares Postgres + bucket `books`; Neon Auth **off** (we use Better Auth, D039); new branches expire after 7 days, except `dev` |
| Authentication/email | Better Auth: Google, or email and password (D106, D117); OAuth credentials/callback setup pending; no SMTP / no password-reset email. Support/abuse contact handled manually |
| Hosting | Web on Vercel, API on Render (D076) |

### Env files (names only — all gitignored)

| File | Written by | Variables |
|---|---|---|
| `.env.local` (repo root) | `neon deploy` / `neon env pull` | `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `NEON_BRANCH`, `NEON_BRANCH_ID`, `NEON_FUNCTION_HOST_SUFFIX`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION` |
| `apps/api/.env` | copied from `.env.example` | `NODE_ENV`, `PORT`, `WEB_ORIGIN`, `TRUST_PROXY`, `BETTER_AUTH_SECRET`, `S3_BUCKET`, `S3_FORCE_PATH_STYLE`, `JOBS_ENABLED`, `GOOGLE_*`; optional `PROXY_SHARED_SECRET`, `WEBHOOKS_ENABLED` |
| `apps/web/.env.local` | copied from `.env.example` | `API_URL`, `NEXT_PUBLIC_APP_URL`; optional `PROXY_SHARED_SECRET`, `STORAGE_ORIGINS`, `NEXT_PUBLIC_ABUSE_EMAIL` |

The API maps Neon's names onto its own (`apps/api/src/load-env.ts`): `DATABASE_URL_UNPOOLED→DIRECT_URL`, `AWS_*→S3_*`.

---

## 4. Installed tooling

### On this PC

| Tool | Version / scope | Notes |
|---|---|---|
| Node.js / npm | 24.18.0 / 11.16.0 | `.nvmrc` pins 24 |
| Neon CLI (`neon`) | 9.9.9, global npm | Signed in (profile `DEFAULT`) on 2026-11-25 |
| Neon plugin (skills + MCP) | user level — Claude Code, Claude Desktop, Codex, Cursor, Grok Build, VS Code | Installed by `neon init -y` |
| Neon agent skills | user level: `neon`, `neon-postgres`, `neon-object-storage`, `neon-auth`, `neon-functions`, `neon-ai-gateway`, `neon-realtime` | `neon skills status --global` → all up to date (2026-11-25) |
| Neon MCP server | Claude Code via plugin (`plugin:neon:neon`, **needs OAuth sign-in via `/mcp`** to use); also written into Zed, opencode, Gemini CLI, Antigravity, Pi configs by `neon init` | Optional — the signed-in CLI covers what we need |
| Playwright browsers | Install with `npx playwright install chromium firefox webkit` from `apps/web` | Used by `npm run test:e2e` |

### In this repo

| What | Where |
|---|---|
| Workspaces | root `package.json` (`apps/api`, `apps/web`); root deps `@neon/config`, `@neon/env` added by `neon init` |
| Key versions | Next 16.4.6, React 19.3, Express 5.3, Better Auth 1.7.28, Prisma 7.10.1, TypeScript 6.0.3, Tailwind 4.3, Vitest 5.1, pdfjs-dist 6.5, epubjs 0.3, Oxlint + `@cloudflare/oxlint-config` — full list in `CREDITS.md` |
| shadcn/ui components | `apps/web/src/components/ui/` (radix-nova style) |
| Project agent skill | `.claude/skills/ui-design/SKILL.md` (our anti-"AI slop" UI rules) |
| Agent guide | `AGENTS.md` (+ `CLAUDE.md` → `@AGENTS.md`, `apps/web/AGENTS.md` from Next.js) |
| Not installed (waiting for OK) | `heydamir/unslop` skill (contains runnable scripts) |

---

## 5. Known issues

| Issue | Impact | Plan |
|---|---|---|
| npm 11 held back install scripts for `prisma`, `@prisma/engines`, `esbuild` | None so far | If Prisma complains: `npm approve-scripts prisma @prisma/engines` |
| Project lives in OneDrive | npm installs can hit EPERM/ENOTEMPTY while OneDrive syncs | Pause OneDrive sync and retry; never run two installs at once |
| Neon free plan: 5 GB object storage, 5 GB/month egress, 1 GB Postgres | Fine for development; egress is tight for a public launch | Choose production storage at deploy (P001) |
| Development uses Neon's `production` branch | Dev data mixes with future prod data | Create a `dev` branch before deploying (`neon checkout dev --create`) |
| epub.js is unmaintained and `npm audit` lists advisories for its parts | None found reachable | Never run `npm audit fix --force`: it installs a 2018 epub.js |
| Books saved before 2026-12-25 may show a slightly high EPUB percentage | Cosmetic | Corrects itself at the next Save |
| CI on `main` was red after PR #26 (2026-12-28) | Sign-in at 1024×700 scrolled 4px on Linux fonts; two tests measured sub-pixel sizes | Fixed in `docs/readme-update`: book sits 10px higher on mid-size screens; tests wait for the menu animation and round button sizes. EPUB: a chapter picked right after opening could be undone by the first resize; resizes now wait for a jump to finish |

---

## 6. How to run

```bash
npm install                    # repo root
npm run db:deploy -w api       # apply migrations to the linked Neon branch
npm run dev                    # api :4000 + web :3000
npm run typecheck && npm run lint && npm test
npm run test:e2e               # Chromium; E2E_ALL_BROWSERS=1 adds Firefox and Safari's engine; E2E_PORT picks the port
neon deploy                    # re-apply neon.ts and re-pull Neon env into .env.local
npm run storage:cors -w api    # (re)apply bucket CORS
```
