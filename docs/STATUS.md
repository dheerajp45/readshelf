# Project status — what's built, what's left, what's installed

**Purpose:** one place where any human or AI agent can see the real state of the project.
**Rule for agents:** update this file whenever you build, verify, install, or set up something. Never write secret
values here (passwords, keys, connection strings) — names and locations only.
**Related:** `PROGRESS.md` = the exact next step · `DECISIONS.md` = why things are the way they are · `CREDITS.md` = open-source we use.

_Last updated: 2026-12-25 (landing bands and animations)_

---

## 1. Snapshot

### Realistic open book (D116, 2026-12-25)

- Sign-in, sign-up, the landing hero and the phone/tablet Notes book share one drawn book (`apps/web/src/components/open-book/`). Pure CSS with small inline SVG masks; no images. Both pages on tablet and laptop; on phones the left page runs off the screen.

### Account menu (2026-12-25)

- The theme choice left the desktop account menu; the top-bar icon switches light and dark, and "Match system" stays in Settings, Appearance. The menu now shows the name and email, then Account settings, Reading settings, Your devices and Sign out.

### Landing page bands and animations (D115, 2026-12-25)

- Each landing section is a full-width colour band (plain, soft grey, light ink-blue) and the closing call to action is a solid ink-blue band. Analytics has its own full-width layout. The Webhooks section is gone from the landing page only; the feature stays in Settings.
- Each illustration plays once when it scrolls into view (`components/landing/landing-motion.tsx`, `landing.css`), plus small hover, press and change effects. The previews can be tried: highlight colours, heatmap day labels, page jump and a mini public shelf; the top menu marks the current section (`landing-nav.tsx`). No new library. With reduced motion or no JavaScript the finished page shows straight away.

### Offline reading upgrade (D114, 2026-12-24)

- Log reading is a round button on each Library book, a large action in the three-dot menus, and in the reader menus. Home has **Start offline reading** (book chooser, timer, or log straight away, plus upload). Code: `components/offline/`, `components/reader/log-reading-dialog.tsx`, `lib/offline-reading.ts`.
- Logs accept the paper copy's page numbers; past logs can be edited and deleted with undo of the saved place. Timer and past logs are not offered inside the reader. The timer is per browser.
- Migration `20261224120000_d114_offline_reading` (three nullable columns) applied to the linked Neon `production` branch on 2026-12-24 with owner approval.
- Verified: typecheck, lint, API and web unit tests, all database-backed API tests (including `offline-logs-integration.test.ts`) on a throwaway local Postgres, and Playwright. Not tried on a physical phone.

### CI Playwright search fix (2026-12-24)

- Section search stays disabled until the client has hydrated. The top-bar field is in the server HTML, so Playwright could fill it before React owned the value; the text was wiped and Library search never filtered. After hydration the field enables and typing, `?q=`, and Ctrl K work as before.
- Verified: typecheck, lint, and Playwright 72/72 with `CI=true` (one worker, Next dev server).

### CI typecheck fix (2026-12-24)

- `/settings/[section]` now types `params` as `Promise<{ section: string }>`, matching the other dynamic pages. Next's global `PageProps` helper exists only after `next dev`, `next build`, or `next typegen`, so `tsc --noEmit` on a clean checkout failed in CI.

### Three review fixes (2026-12-24, uncommitted)

- PDF thumbnails release each page's pdf.js resources (`page.cleanup()`) after the render settles.
- Reader paper log saves the pending place before posting; if that save fails, an unticked log never moves the reader back (D091).
- `deleteBook` reads the storage keys and deletes the row under the same user-row lock as cover saves (D112), so no cover is orphaned.
- Verified: typecheck, lint, unit/API tests, and `e2e/log-reading.spec.ts` + `e2e/reader.spec.ts` (21 tests) on a production build.

### PDF page thumbnails in Contents (Round 5 reader spec, 2026-12-24, uncommitted)

- PDF Contents (desktop panel and phone sheet) has **Outline** and **Pages** tabs. Pages is a 3-column thumbnail grid with page numbers; every page on screen (both pages of a spread) gets an accent ring and `aria-current="page"`. A click or Enter calls the same `goToOutline` path as outline rows, so Read/Skim and auto-save rules are unchanged. Arrow keys, Page Up/Down, Home and End move focus through the grid. Without a PDF outline, Pages opens first. EPUB is unchanged.
- Thumbnails come from the pdf.js document that is already open (D085, no second download). Only rows near the viewport are in the DOM (about 27 tiles for a 600-page book). Visible tiles (IntersectionObserver) render one at a time from idle callbacks after the reader's first page is ready, 120 CSS px wide at up to 2× pixel ratio, as WebP object URLs. An LRU cache keeps 150 images per document and frees the rest. Renders are cancelled when tiles scroll away or the panel closes. Pages keep their own colours in every theme. Code: `apps/web/src/components/reader/pdf-thumbnails.ts` and `pdf-thumbnail-grid.tsx`.
- Verified: typecheck, lint, unit tests (`tests/pdf-thumbnails.test.ts`), and all 13 tests in `e2e/reader.spec.ts` on a production build. Checked at 1280 and 375, plus the dark reading room, and in a one-off 600-page check.

### Phone Settings section screens (Round 5, 2026-12-24, uncommitted)

- Below 1024px `/settings` is a searchable section index, and each section has its own screen at `/settings/{account,reading,analytics,appearance,devices,integrations,danger}` with a back bar and no dock. Unknown names show the 404 page.
- From 1024px up the single page is unchanged; `/settings/<section>` redirects to `/settings#settings-<section>`. On phones, `#settings-<section>` and `?deleteAccount=1` redirect to the matching screen.
- Verified on a production build: typecheck, unit tests and the Playwright specs for settings, Google auth, smoke and analytics. Checked at 375 and 1280 in both themes with mocked APIs.

### One section search and selected states (D113, 2026-12-24, uncommitted)

- One search per page: the desktop top bar (Ctrl K / ⌘K), or the top of Library and Settings below 1024px. Library filters books; Settings filters whole sections by section and row label; on Home and Analytics, Enter opens `/library?q=`. The query lives in `?q=`.
- Segmented controls, tabs and toggles use an accent-soft fill with a 1px accent edge (`apps/web/src/lib/selected-control.ts`). Library sort is remembered in `localStorage`. The landing menu has a 44px close button and moves focus to the chosen section.
- Verified on a production build: typecheck, lint, unit tests and the Playwright specs for library, settings, reader, smoke, showcase, analytics and Google auth.

### Home vs Analytics split (D113, 2026-12-24, uncommitted)

- **Home** (`components/home/home-view.tsx`) is for getting back to reading: H1 "Home" + "Pick up where you left off."; **Continue reading** (up to 5 books opened and not finished, newest `progressUpdatedAt` first — large first card, smaller rest, cover/progress/"Last read …", whole card links to `/read/<id>`); empty states "Upload your first book" (no books) and "Start reading" (only unopened books); **This week** card (Today, This week, Current streak + a Mon–Sun bar strip from the existing summary/heatmap) with "See all analytics"; paper-log hint pointing to the Library menu / reader. Each section has its own skeleton and error banner with Try again. Selection logic: `components/home/home-reading.ts`.
- The 365-day heatmap, day breakdown, all-time total and longest streak are no longer on Home; they live only on **Analytics** (unchanged D110 content, plus the tracking note and a heatmap skeleton while loading).
- Markers (2026-12-24): the Mon–Sun strip labels today "Today" (weight 500 + small accent dot), with no outline on its bar. Heatmap cells use one line per marker: today a thin muted ring, the selected day one ink ring (also the landing preview).
- Landing on phones (2026-12-24): only book pages get the navy hardcover (`PhoneBookCover` in `landing-showcase.tsx`); the hero note is a yellow slip, the laptop/phone previews have dark device frames, and app panels stay plain cards.
- No API or query-key changes. Tests: `tests/home-reading.test.ts`, `e2e/home.spec.ts` (ordering, empty states, independent errors, 1280/375 light/dark). Verified on a production build: typecheck, lint, web unit tests, Playwright home + analytics + smoke (22/22).

### Paper "Log reading" repair (2026-12-24, uncommitted)

- Fixed: dialog had no date (every log stamped "now"); Library entry points passed no current place (form always page 1 / 0%, no move-back choice, no shelf/activity refresh); reader form kept stale defaults from first mount; EPUB move-back checkbox never appeared; reader kept showing the old page and could auto-save it over a moved place.
- API: `POST /books/:id/offline-log` accepts `date` (`YYYY-MM-DD`, account timezone): today = now, past day = local noon so minutes land on that heatmap day; future dates → 400 `INVALID_DATE`. Rules moved into `services/offline-log.ts` (unit-tested). No migration.
- Web: form remounts per open, defaults to the saved/live place and today in the account timezone, mirrors the server EPUB % conversion for the D091 checkbox, updates the books cache and invalidates books + activity queries. Reader adopts the server progress (cancels queued auto-save) and jumps to the logged place (EPUB without cfi scrolls to charOffset). Menu copy: "Log paper reading".
- Verified: root typecheck/lint/test; Playwright `log-reading.spec.ts` (Library desktop menu + mobile sheet light/dark, reader desktop menu + mobile tools) plus `reader.spec.ts` and `library.spec.ts` (23/23) on a production build.

### D110 — Private Analytics, heatmap repairs, Settings grouping (2026-12-20)

Branch: `polish/home-analytics`. No migration, dependency change, commit, or deployment.

- Added private `/analytics`, linked from navigation between Library and Settings, from Home (“View analytics”), and from Settings → Analytics. Home remains at `/home` and remains the default sign-in destination. Signed-out `/analytics` returns through sign-in to `/analytics`.
- Added `GET /api/v1/activity/books`, owner-scoped, `Cache-Control: private, no-store`. Completed books follow the library rule `percentComplete >= 100`. Saved PDF progress sums clamped `furthestPosition.page` for PDFs with valid totals. EPUB shows saved percentage only. Missing totals show “Progress unavailable”.
- Heatmap is a Monday-first calendar with month and weekday labels. Today comes from the server’s account-timezone date, including on the public showcase where the heatmap end date is used. Arrow keys move focus, one cell is a tab stop, and “Choose a day” provides a date input. Labels distinguish no reading and less than one minute.
- Impossible calendar dates return 400 `INVALID_DATE` on private and public day-detail routes. The public sharing gate still runs first.
- Settings order: Account, Reading, Analytics, Appearance, Devices, Integrations, Danger zone. Timezone controls moved into Analytics, include the saved timezone even outside the fallback list, preserve a failed choice, and offer retry. Timezone changes invalidate the summary and all cached day details.
- Existing public activity sharing is preserved. Its settings copy says completed-book and saved-progress analytics remain private. New analytics fields are absent from public activity responses.
- Progress saves, paper logs, uploads, renames, and deletions invalidate book analytics as applicable.
- Automated checks: typecheck, lint, production build, API unit tests, web unit tests, and Playwright. Database-backed integration tests in `apps/api/tests/database-integration.test.ts` are skipped because no isolated `TEST_DATABASE_URL` is configured; they refuse to run against the application database.
- `npm audit` still reports 6 advisories (1 moderate, 5 high) whose fixes require deferred major changes to `epubjs`, `prisma`, and `happy-dom`. No forced fix was applied.
- Module-format warnings remain for `oxlint.config.ts` and `apps/web/vitest.config.ts`. Removing them would require changing module configuration more broadly, including the suggested root `"type": "module"`, so they are documented and left unchanged.
- Unverified: signed-in use against real account data and real books, live public sharing changes, physical touchscreen interaction, and physical Escape in native fullscreen. Deployment configuration remains separate.
- The broader visual redesign remains a later discussion.


### D109 repair verification (2026-12-20)

Branch: `fix/d109-repair-and-ci-green`, based on merged PR #18. No migration or dependency changes.

- Serialized starts and checkpoint/end mutations with owner-scoped row locks; duplicate start keys cannot cross books. Removed redundant post-lock reads.
- Fixed retry scheduling, visibility generation invalidation, fresh session keys after hide/show, and overlapping checkpoint prevention. Added three hook regressions.
- Included the prior repair pass: single-dataset activity summary, date validation, activity query invalidation after paper logs, and session service tests.
- Fixed stale signup smoke assertions. The reproduced settings failure was an open delete dialog hiding the background heading from accessibility queries. The test now waits for the dialog with the existing 15-second allowance.
- Verified production build, typecheck, lint, API 93 and web 82 unit tests. Focused auth/smoke E2E: 12 passed; full browser suite result recorded below.
- Live consent dialog reviewed at 375/768/1440 widths in light/dark; initial checkbox, keyboard focus containment and Escape dismissal checked. Screenshots saved in local T3 browser-artifacts. Automated auth checks cover reduced motion/theme persistence.
- Live signed-in Home, slow real-book opens, activity sharing/redaction, and real Google OAuth remain unverified: the shared browser has no authenticated session. Session service tests use transaction mocks, not live PostgreSQL concurrency. Physical fullscreen Escape/touch remain manual.
- Dependency advisory majors stay deferred. No merge or production deployment performed.


### D109 — Core quality + reading activity (2026-12-19)

Branch: `feat/core-quality-reading-activity`.

**Baseline before edits:** typecheck clean; oxlint clean; api 77 + web 78 unit tests; production build green. `npm audit fix` (no `--force`) reduced advisories **11 → 6**. Remaining: `@xmldom/xmldom` via runtime `epubjs` (client-side own EPUB parse), `effect` via Prisma CLI, `happy-dom` (dev tests) — all need major bumps / force; not applied. Exposure: epubjs is the only runtime client path; Prisma/effect and happy-dom are tooling.

**Decision:** D109 recorded (amends D047 / supersedes P014 idle cutoff).

**Shipped in tree:**
1. Google signup: **Continue with Google** opens an accessible consent dialog when page consent is missing; Cancel closes without OAuth; Agree and continue starts OAuth; email checkbox unchanged.
2. Reader: page-shaped skeleton through download / init / restore; % when known; removed only at `readyPhase === "ready"`; Back to Library + failure/retry kept.
3. Sessions: start when ready+visible; 60s checkpoints; end on hide/unmount with `keepalive`; gap &gt; 90s closes at last confirmed; overlap attributed to newest `startedAt` then session id; webhooks still start/end only.
4. `/home` in nav + proxy; default post-sign-in destination (`safeAuthNext` → `/home`); summary/streaks/365-day heatmap + day detail; timezone in Settings; **Share reading activity** in showcase settings; public heatmap/day with private-book redaction.

**Migration:** `20261219000000_d109_activity_sessions` applied to the linked Neon `production` branch (dev target per D100 / STATUS) via `db:deploy` on 2026-12-19 after owner go-ahead. Production deploy of app code remains separate.

**Verification (initial):** root typecheck/lint/build green; api 86 + web 79 unit tests; Playwright `google-auth` 7/7.

**Repair pass (2026-12-19, uncommitted):** session start/checkpoint/end serialize with `FOR UPDATE`; client-session key cannot switch books; reader hook keeps lifecycle-local state with failed-start retry and stale-response ignore; activity summary uses one aggregation pass; paper-log refresh invalidates Home queries; added session + DST/timezone unit tests. Manual still open: live Google OAuth, multi-device overlap on real devices, physical Escape/touch.

### Cleanup & quality pass (2026-12-18)

Full dead-code / code / UI / UX audit on `fix/reader-fullscreen-navigation` (ran on top of the in-progress reader/D108 working tree; no commit made). Baseline before changes was fully green (typecheck, oxlint, api 77 + web 78 unit tests, build) and stayed green after.

**Removed (all proven unused by knip + manual grep across static/dynamic imports, string refs, tests, and route conventions):**
- Files: `apps/web/src/components/library/usage-meter.tsx` (replaced by the Library reference, no importers); shadcn UI primitives never imported anywhere — `components/ui/badge.tsx`, `card.tsx`, `separator.tsx`; default create-next-app SVGs `public/{file,globe,next,vercel,window}.svg` (0 refs).
- Dead exports (definition only, no refs, no doc/spec role): `isAtOrAheadOf` (`services/progress.ts`), `selectionViewportRect` (`lib/highlight-colors.ts`), `PageTitle` (`components/form.tsx`).

**Kept deliberately (knip false positives / intentional):** `neon.ts` + `@neon/config` (IaC entry run by `neon deploy`), `@tailwindcss/turbopack` (loader in `next.config.ts`), `public/sw.js` (registered by string in `pwa-register.tsx`), `docs/design/render-mockups.mjs` (doc tool). Spec constants `CHAR_COUNT_RULE_VERSION` (D084/P009) and `WEBHOOK_TIMESTAMP_SKEW_SECONDS` (P017) left in place as documented protocol values. Unused shadcn sub-exports (Tooltip/Dialog/Sheet/AlertDialog/DropdownMenu variants) left as vendored primitive API (tree-shaken out of the bundle).

**Audit result — no new code bugs found.** Source has zero `TODO/FIXME`, zero `any`/`@ts-ignore`/unsafe casts, no stray `console`/`debugger` in web src (API `console` is intentional operational logging). Every user-data mutate-by-id is preceded by a `findFirst({where:{id, userId}})` ownership check → no IDOR. Public showcase endpoint is scoped (enabled+visible flags, minimal fields, IP rate-limited). Auth gates, zod validation, SSRF guard and HMAC signing all present. Web UI is strongly accessible (aria-label/live/busy/current/invalid, sr-only, roles; no raw `<img>`). All six public routes (`/`, `/sign-in`, `/sign-up`, `/terms`, `/privacy`, `/report`) serve 200 in `next dev` with zero errors/hydration warnings in the log; 404 returns 404.

**Open — needs owner decision (not actioned):**
1. **`ApiKey` Prisma model + its relations remain in `schema.prisma`** though D098 deferred personal API keys and the routes/UI/bearer were removed. Dropping it is a schema/migration change → needs approval.
2. **`npm audit`**: 11 vulns (1 critical `cross-spawn`, 5 high incl. `happy-dom` dev-only and `@xmldom/xmldom` via runtime `epubjs`, `prisma`/`effect` dev; 5 moderate dev tooling). All fixes need major bumps (`audit fix --force`) which are out of scope per instructions. `epubjs`→`@xmldom/xmldom` is the only runtime-facing one (client-side parsing of the user's own uploaded EPUB).
3. **Root dep `@neon/env`** has no code references (only `@neon/config` is used, in `neon.ts`). It is Neon deploy tooling added by `neon init`; removing it could affect `neon deploy`/`neon env pull` → left for owner to confirm.
4. **`jszip`** is imported by `e2e/reader-fixtures.ts` but only resolved transitively (not declared in `apps/web` devDependencies). Works today; declaring it explicitly would need a lockfile change.
5. **Live UI/UX audit of signed-in pages** (library, settings, reader, showcase) not performed here — needs a live Neon DB + authenticated Google session (no credentials in this environment). Public pages were checked live.

### Reader chrome polish (2026-12-18)

- Mobile **Save progress** hit target raised to the same 44×44 floor as other top-bar controls (removed the 30px height override).
- Reading-bar selected chips (Scroll/Pages, 1/2) use elevated surface + brand-accent outline, matching Display selected chips in dark reading room.
- Saved-status dot uses muted foreground ink instead of green; pending/saving stay orange; error stays destructive.
- Display panel group labels and stepper values drop from semibold (600) to medium (500).
- Wide screens: view bar + progress footer share one `.reader-bottom-chrome` band (single top border, transparent children, tighter padding).
- Files: `reader.css`, `reader-display-panel.tsx`. Verification: web typecheck + oxlint.

### Save progress moves the furthest point (D108) — 2026-12-17

- Explicit **Save progress** now sets both `currentPosition` and `furthestPosition` (and the library %) to the saved place, including backward, so the furthest pill/rail never sits ahead of a place the reader deliberately saved. Decision recorded as D108 (amends D050/D102).
- Auto-save rules are unchanged: forward-only current, furthest only raises in Read intent (max), Skim never raises it, scrolling back without Save changes nothing. Paper/offline logs keep furthest max-only.
- Leaving Skim restores the pre-skim continue point with `preserveFurthest: true`, keeping the high-water mark instead of lowering it.
- Modules: `apps/api/src/services/progress.ts` (`applyProgressWrite`), `apps/api/src/routes/books.ts` (`preserveFurthest` field), `apps/web/src/hooks/use-progress-saver.ts`, `reader-shell.tsx`, `e2e/reader-fixtures.ts`, `e2e/reader.spec.ts` (new "Save progress moves the furthest point" test), `apps/api/tests/progress.test.ts`.
- Docs updated: `DECISIONS.md` (D050/D102 amendments + D108), `SYNC.md`, `CONCEPTS.md`, `FLOWS.md`, `API.md`.

### Reader mobile chrome density (2026-12-17)

- Impeccable critique findings addressed: mobile chrome stacked four fixed bands (top bar, FAB strip, view bar, progress footer) over the book; layout controls were duplicated between Display and the view bar; the FAB was a static full-width strip rather than a floating assist ball; the selection toolbar sat under the bottom chrome.
- Mobile top bar (≤768px) now keeps Back, title/save status, Dark, Save and overflow; Annotations lives in the tools menu at that width. The view bar stays above the footer on wide screens.
- At ≤768px the view bar and footer collapse into one bottom strip: progress rail, place label + reading mode, Scroll/Pages, 1/2 pages (compact labels, full accessible names), Fullscreen and Previous/Next page buttons, clear of the safe area. The page 1/2 choice remains reachable in paginated mode (D107).
- `reader-display-panel.tsx` no longer repeats Scroll/Pages or Pages-per-view for EPUB or PDF; it keeps theme, font/type, spacing, margins, PDF zoom/fit/page jump and dark reading room, with a pointer to the reading bar.
- Floating assist FAB restored at ≤768px: bottom-end, safe-area offset above the strip, opens the existing tools menu, hides with `chrome-hidden` / immersive fullscreen and while a passage is selected (so Highlight/Note do not collide with it). The mobile selection toolbar is raised above the strip.
- Files: `reader-shell.tsx`, `reader.css`, `reader-view-controls.tsx`, `reader-display-panel.tsx`, `e2e/reader.spec.ts`.
- Verification: root `npm run typecheck` and `npm run lint` clean; 78 web unit tests green; 11/11 Chromium reader tests green. Screenshots at 375/320px checked for strip fit and selection-toolbar clearance. Physical Escape in native fullscreen and real touch devices remain manual checks.

### Reader PDF scroll + Display theme (2026-12-17)

- PDF Scroll mode keeps one slot per page (no before/after spacers) so long books don’t drift into empty “Page N” shells after a fast scrollbar drag. Only nearby slots mount a canvas; IntersectionObserver no longer resets on every page tick.
- Portaled reader overlays (Display popover/dialog, menus, sheets, note dialog) carry `data-reader-theme` so Dark reading room / dark book theme styles the option menus, not only the shell. Field `::selection` in the reader theme is stronger so the page-number highlight stays visible.
- Page navigation row no longer uses `flex-1` on the go-to form (that left a wide empty gap before Next). PDF pages paint at device-pixel scale and size in CSS pixels so fit-width / retina stays sharp.
- Display selected chips (Scroll/Pages, Fit width/page, EPUB segments) use an elevated surface plus brand-accent ring so the active choice stays obvious in dark reading room (CSS vars, not `html.dark`).
- Branch: `fix/reader-fullscreen-navigation`. Checks: web typecheck + oxlint; `pdf-scroll` / page-layout / reader-keys unit tests green. Manual: fast-drag a long PDF in Scroll, then open Display with Dark reading room on.

### Reader fixes (2026-12-17)

- Fullscreen uses the full reading area with temporary controls. Moving the pointer or tapping inside EPUB chapters reveals the controls. Chapter keyboard events also reach the fullscreen shortcut handler. Opening a study panel reserves space for the panel and controls.
- PDF Scroll tracks the page at the viewport midpoint, including at high zoom. A click on either facing PDF page sets the precise target for progress and bookmarks. The first spread disables Previous even when page 2 is active. Both display panels disable unavailable two-page mode on narrow screens.
- Regression coverage in `apps/web/e2e/reader.spec.ts` uses the real rendering engines with generated books and mocked API/storage. Physical Escape in native fullscreen and real-device touch remain manual checks.
- Verification passed for typecheck, lint, 77 web unit tests, 75 API unit tests and 11 Chromium reader tests. The API PDF metadata test timed out under concurrent load and passed with the API suite limited to two workers. The expanded 250% zoom case also passed separately for forward and backward scrolling and intentional save.

### Reader fullscreen and one/two-page views (D107) — merged (2026-12-16)

- Branch `feat/reader-fullscreen-spread`: per-book `pageLayout` (`single`/`double`) for EPUB and PDF; force single below 900px stage width without overwriting the saved choice; PDF consecutive pairs with spread turns and fit across visible pages; user-triggered fullscreen with chrome auto-hide/reveal (F / Esc); view bar + display panel controls.
- Modules: `page-layout.ts`, `use-reader-fullscreen.ts`, `reader-view-controls.tsx`, plus wiring in `reader-shell`, `epub-reader`, `pdf-reader`, preferences, and CSS.
- Checks: web typecheck and oxlint clean; 77 web unit tests green. Local Chromium with mocked account/storage verified EPUB spread rendering, narrow single-page fallback and spread restoration; PDF spread navigation and exact page jumps passed. In-app fullscreen fallback exited with Escape; physical Escape in native fullscreen was not verified.

### Dual sign-in methods (D106) — implemented and verified (2026-12-16)

- Email/password and Google both available on `/sign-in` and `/sign-up`. Existing Google-only users keep working; Settings shows **Set password** (fresh session) or **Change password**, plus **Connect Google** when missing.
- Better Auth: `emailAndPassword` enabled; `disableImplicitLinking: true` so matching email alone never merges. Explicit `/link-social` requires same verified Google email. Password reset / SMTP remain off. Password-only signups start unverified; linking Google verifies the email for uploads.
- API: `GET /api/v1/account/auth-methods`, `POST /api/v1/account/password` (server-only Better Auth `setPassword`). Account deletion accepts password confirmation or fresh Google reauth.
- Checks: root typecheck; api/web oxlint clean; api 75 + web 73 unit tests; Playwright `google-auth` + `settings` green (mocked OAuth). Live Google consent and live Connect Google still need a human browser pass.
- Docs: D106 recorded; D103/D105 annotated. No new runtime dependency, schema migration, commit, or deploy.

### Legal pages reference — implemented and verified (2026-12-10)

- Implemented the owner's `legal-pages.html` on `/terms`, `/privacy`, and `/report` and `not-found.html` on `not-found.tsx`: minimal public top bar (`Brand`, `ThemeToggle`, `Sign in`), document switcher with orange active indicator (`aria-current="page"`), sticky desktop "On this page" section rail beside a `65ch` paper article surface, highlighted contact callout on `/report` (`NEXT_PUBLIC_ABUSE_EMAIL` configured vs honest unset fallback), restrained missing-volume shelf motif on 404, and quiet footer.
- Modules: `components/legal/legal-shell.tsx` + `legal-shell.css`, `app/terms/page.tsx`, `app/privacy/page.tsx`, `app/report/page.tsx`, `app/not-found.tsx` + `not-found.css`. No dev-only preview toolbar or extra font dependencies added; existing product copy preserved.
- Checks: web typecheck and oxlint clean; `smoke.spec.ts` passes across `/terms`, `/privacy`, `/report`, and `404` in light and dark modes with zero horizontal overflow.

### Public showcase reference — implemented and verified (2026-12-10)

- Implemented the owner's `Downloads/public-showcase.html` on `/u/[username]`: minimal public top bar (wordmark, saved-theme toggle, create-your-own-shelf link), profile header with a factual `N books · N finished · N in progress` summary, All / In progress / Finished filter with real counts, 2→3→4 column shelf, four calm paper/stone/slate/linen typographic covers with a spine crease, a finished bookmark ribbon, and a 2px orange progress line with a mono percentage.
- Privacy unchanged (D095): the public payload stays books + progress only. The shelf renders text, not links — no reading, download, highlight, note, or file affordance exists on the page, and the test suite asserts the shelf contains zero links. Books remain per-book opt-in with the profile off by default.
- States are real: loading skeletons, `0 books on this shelf` empty, filtered-empty, `Showcase not found` (no retry, since it is a 404), and `Couldn't load showcase` with a working retry that refetches the same query.
- `generateMetadata` adds a description plus `robots: { index: false }`; the page is not in the proxy matcher, so it works signed out.
- Modules: `app/u/[username]/page.tsx` (shell, header, footer), `components/showcase/public-showcase.tsx` (query, filter, states), `components/showcase/showcase-cover.tsx` + `public-showcase.css` (covers and shelf grid). The library's cloth `BookCover` had this page as its only usage, so it and the unused `--color-cover-*` tokens were removed; no dependency was added (JetBrains Mono from the reference was replaced by the existing mono token).
- Checks: web typecheck and oxlint clean; 73 web unit tests; Playwright 35/35 including six new showcase tests (375/768/1024/1440 in both themes with no horizontal overflow, real filter counts, zero shelf links, empty/not-found/error + retry, signed-out theme toggle). Renders inspected at 375/768/1440.
- Limitations: automated checks mock the public API; no live signed-in account toggled a real showcase, and showcase indexing policy (D104) is still open — the page currently opts out of indexing.

### Reader reference — completion and correction pass (2026-12-10)

- Completing the owner's `Downloads/reader.html` reference on `/read/[id]`. The inherited implementation had type/lint failures, two failing unit tests, and unverified renderer changes.
- Reader fixes cover EPUB selection typing and null guards, keyboard ownership, publisher font restoration, paginated geometry, self-hosted fonts inside the EPUB iframe, current-versus-furthest progress, passage notes linked to highlights, preserved note drafts on failure, and full mobile tools.
- PDF fixes include current-page text availability (an image cover does not classify the entire book), bounded navigation, fit width/page, canvas cancellation during zoom, and saved-page restoration while page geometry settles. Display preferences for both formats use existing per-book settings with serialized writes, exit flushing, and visible failure/retry.
- Added real EPUB/PDF fixture coverage in `e2e/reader.spec.ts` and `reader-fixtures.ts`: the actual rendering engines open generated original-text books; only account/storage/API responses are mocked. No live account or storage changes.
- Verification complete (2026-12-10): root `npm run typecheck` passed; `oxlint` clean in both `web` and `api`; all 139 unit tests passed (66 API + 73 web); full Playwright suite passed 29/29 (`google-auth`, `library`, `reader`, `settings`, `smoke`), including EPUB/PDF responsive checks at 375/768/1024/1440px in light and dark themes, PDF dark page treatment, Skim progress isolation, passage-note retry, and per-book display restore. Fixed a narrow-screen top-bar middot separator when the location label is hidden. Existing landing/auth/library/settings work is preserved. No new runtime dependency, database change, commit, or deployment.

| Item | State |
|---|---|
| Design (12 phases) | Done — decisions through D106; redesign in progress; latest auth, Library, and Settings references implemented and verified |
| Product name | **Readshelf** (D101); repo/Neon project id may stay `book-reading` |
| Current milestone | **Final pass** 🟡 written — `/terms` `/privacy` `/report` + SECURITY (P007 waived) |
| Milestone 1–7 code | ✅ all approved |
| Final pass | 🟡 written 2026-12-08 — awaiting human review |
| Deferred | Catalog; personal API keys (D098); production deploy |
| Next | Owner Google OAuth credentials + real login; legal review; hosting/environment decisions |

### Google login `INVALID_ORIGIN` fix (2026-12-10)

- Symptom: "Continue with Google" returned `{ "message": "Invalid origin", "code": "INVALID_ORIGIN" }`.
- Root cause: `apps/api/.env` defined `WEB_ORIGIN` twice. dotenv keeps the last value, which was the deployed Vercel URL with a trailing slash, so the API running at `localhost:3000` rejected the local origin in Better Auth's origin check (and the literal comparison in the sign-in hook). Production was unaffected — the deployed `sign-in/social` returned a live Google consent URL (200).
- Fix: `apps/api/src/env.ts` now normalizes `WEB_ORIGIN` to a bare origin (`new URL(value).origin`, dropping path/trailing slash) so a sloppy env value can never break the literal Origin comparison. The duplicate `WEB_ORIGIN` line in `apps/api/.env` is commented out; local dev uses `http://localhost:3000`, and the deployed API keeps getting its value from Render.
- Verified: normalization for `…vercel.app/` → `…vercel.app`; auth context trusts `http://localhost:3000`; api typecheck, lint and 66 tests pass.

### Library reference implementation (2026-12-10)

- Implemented the supplied `readshelf_library_library.html` on `/library`: real storage summary, title/author search, grid/list views, compact Continue reading, neutral typographic covers, orange progress, always-visible menus, and actual empty/loading/error/quota states.
- Shared shell now uses a 248px desktop / 216px tablet sidebar with active tick, theme-aware surfaces, solid mobile top bar, shared theme switch and navigation sheet. Only existing Library/Settings routes are shown; no demo state toolbar or fake Notes route.
- Retained reading, reading logs, downloads, metadata editing, confirmed deletion and the existing upload pipeline. Upload dialogs fit short phones, announce failures/completion and block closure/repeat submission in flight. Existing rights acknowledgement retained.
- `GET /books` adds `currentPosition` and `progressUpdatedAt` from the existing progress relation so resume chooses the latest saved position across devices. The query remains user-scoped; no database migration or progress-write changes. Rename cache updates retain resume data.
- Modules: `library-view.tsx` orchestrates query state/search/view/resume; `book-grid.tsx` retains actions and renders either shelf layout; `shelf-cover.tsx` + `library.css` implement reference visuals. Shared `app-shell.tsx` owns navigation. No added dependencies.
- Checks: root typecheck passed; web/API lint passed; all 130 unit tests passed (66 API + 64 web). Six new Library browser tests passed, and 12 auth/public smoke regressions passed. Grid and list checked at 375/768/1024/1440px in both themes with no horizontal overflow; rendered desktop/tablet/mobile and upload samples inspected. Search, edit, download, delete confirmation, upload validation/pending/success/failure, retry, empty/loading/quota and mobile menu focus tested with API fixtures.
- Limitations: automated uploads/session/book data were mocked; no live Google login or storage mutation was performed. Repository-wide lint also checks `docs/design/render-mockups.mjs` and currently fails on its pre-existing style issues; application workspace lint is clean. Unrelated API env changes already in the working tree were preserved.

### Settings reference implementation (2026-12-10)

- Implemented the supplied Settings reference on `/settings`: header, sticky desktop section nav beside a 640px column, wrapping section links below `lg`, and sections Account, Reading, Appearance, Devices, Integrations, and Danger zone. Existing Library/sidebar/mobile shell, focus rings, theme tokens, and routes are unchanged.
- Account keeps real Google identity, verification state, storage meter, and member date, shows name and email as read-only values, and retains the existing public-shelf controls (enable toggle, address, per-book visibility).
- Reading is connected to the existing `GET/PUT /api/v1/settings/reading` defaults (not decorative): paper theme, font size, and line spacing save immediately with pending/saved/error-and-retry states, and the preview reflects the saved values. The reader now opens reflowable EPUBs with the account defaults; changes inside a book debounce-save as a per-book override through the existing `GET/PUT /books/:id/settings`, and per-book settings win over global defaults. No migration or API change.
- Appearance uses the saved `next-themes` preference for Light/Dark/Match system and explains that app appearance is separate from the book paper theme. Devices keeps the real device list, identifies this browser, revokes others, and keeps the home-screen install guidance. Integrations stays collapsed by default in a native accessible `<details>` disclosure with the real webhook create/test/delete controls and one-time secret display. Danger zone stays last, keeps Google reauth plus typed-email confirmation, and never deletes on redirect.
- Modules: `settings-ui.tsx` (section/panel/row/segmented/switch primitives), `account-panel.tsx`, `reading-panel.tsx`, `appearance-panel.tsx`, `devices-panel.tsx`; `lib/reader-preferences.ts` parses/serializes the stored EPUB display shape; `tests/reader-preferences.test.ts`.
- Checks: web typecheck and oxlint clean; 69 web unit tests; Playwright 23/23 including five new Settings tests (375/768/1024/1440 in both themes with no horizontal overflow, reading save + preview, theme persistence, devices/revoke, collapsed disclosure, deletion dialog Escape). Renders inspected; controls stack on phones with 44px targets. Not committed or deployed.
- Limitations: automated Settings tests use mocked API fixtures; no live Google session or real device save was performed. Reading defaults apply to reflowable EPUBs; PDFs keep their own layout and zoom.

### Auth reference implementation (2026-12-10)

- Implemented the owner's supplied open-book HTML on `/sign-in` and `/sign-up`: 960px spread, subtle spine and page edges, orange ribbon, editorial left page, compact wordmark/rule and outlined Google button. Mobile uses one white page up to 420px.
- Book-local colors keep text, checkbox, focus, disabled actions, and errors readable in both app themes. Outside canvas and labeled theme switch follow the shared saved preference; the book stays white. Existing fonts retained.
- Preserved safe return destinations, real OAuth, explicit signup consent, inline errors and pending lock. Legal links use real routes. No demo tabs, fake auth, new dependencies, commit or deployment.
- Code: `components/auth/auth-book.tsx` + namespaced `auth-book.css` for geometry/colors; `google-sign-in-form.tsx` for the form; shared `theme-toggle.tsx` for theme choice. Namespaced CSS avoids the current all-CSS Turbopack loader's missing CSS-module exports.
- Verification: web lint/typecheck and auth + public smoke Playwright 12/12. Both auth routes checked at 375/768/1024/1440px in light and dark with no horizontal overflow, white paper/dark headings, consent styling and gating. Theme persists through auth navigation, reload and landing without hydration errors. Mobile/tablet/desktop renders inspected, including 375x667 scrolling.
- Limitation: automated OAuth responses were mocked; no real Google consent/session round trip performed in this UI slice.

### UI/UX design handoff (2026-12-10)

- Created `docs/DESIGN_PLAN.md`: confirmed requirements versus proposed details, auth book geometry/copy/states, responsive/dark behavior, landing/library/reader/settings/supporting pages, SEO, file map, build order, and acceptance checks.
- D105 records open-book auth, books/cross-device positioning, and the confirmed reader defaults. Updated `apps/web/PRODUCT.md`; auth/marketing copy leads with reading rather than file-format names.
- Created `docs/design/mockups.html` and `render-mockups.mjs`; seven PNG previews cover desktop sign-in/sign-up, mobile sign-up, dark auth, landing, desktop study, and mobile reader. These are authored HTML/CSS previews with embedded existing project fonts, not AI-generated images or application screenshots.
- Prototype-only verification: 40 view/theme/width combinations without horizontal overflow, no JavaScript errors, and working preview consent gating. Application tests were not rerun because application source was not changed.
- Next: review visuals, then implement foundation plus auth when requested. Catalog/API keys remain deferred. Existing app tokens and house skill still need the planned migration.

### Impeccable initialization (2026-12-10)

- Target: `apps/web`, the repository's only UI workspace. Created `apps/web/PRODUCT.md` with confirmed product context; the owner selected equal priority for reading and studying (D104).
- Configured `apps/web/.impeccable/live/config.json` for the existing Next.js root layout. Impeccable's CSP detector reported no policy signals; no source/security changes or live session were started.
- Updated `PRODUCT.md` and D104 to the owner's reference-image palette: orange `#F0944F`, near-black `#0D0D0D`, and light gray `#EFF0F3`, superseding cobalt blue. Mobile, tablet and desktop support, stronger reading usability, and useful public SEO pages remain priorities. UI implementation and `DESIGN.md` are outside this documentation update.
- Context separates existing functionality from proposed SEO/settings routes and preserves catalog/API-key deferrals. No build-path preference was stored and no application code changed.

### Google-only auth change (D103)

- Google sign-in/signup, server-enforced terms acceptance, verified-email policy and safe linking implemented.
- Removed password/reset/change forms, mail sender and Nodemailer dependencies; Google reauthentication replaces deletion password.
- Retained Better Auth schema and verified-email upload guard; no migration or user data deletion.
- Read-only cloud inspection (2026-12-08): users 0, books 0, pending uploads 0, pending object deletes 0; bucket objects 0 / bytes 0. Nothing to clean up; no writes performed.
- Added DEPLOYMENT.md: Google setup, Cloudflare R2 vs Workers, background-worker compute tradeoffs, dev/beta isolation and seven-day branch TTL caveat.
- Automated verification green (2026-12-08): typecheck, lint, api 66 + web 56 unit tests, Playwright 11/11 (smoke + Google auth with substituted OAuth).
- Real Google OAuth wiring verified locally (2026-12-08): owner's client credentials in `apps/api/.env`; API returns a live `accounts.google.com` consent URL for scopes `email profile openid` with redirect `http://localhost:3000/api/auth/callback/google`, through both Express and the Next rewrite; Google serves the consent page without `redirect_uri_mismatch`/`invalid_client`. Human consent + signed-in session still to be completed in a browser.

---

## 2. Build status by milestone

Status keys: ✅ done · 🟡 written, awaiting human review · ⬜ not started

### Milestone 1 — auth + library + upload/delete

| # | Module | What it covers | Status |
|---|---|---|---|
| 1 | Project setup | npm workspaces, Node 24 pin, Prettier/Oxlint (`@cloudflare/oxlint-config`), agent guide, UI skill, credits, env examples, `/api` rewrite, route guard | ✅ approved 2026-11-25; lint→oxlint 2026-12-08 |
| 2 | Database schema | Better Auth tables, Book, PendingUpload, PendingObjectDelete, ModerationAction; first migration | ✅ approved 2026-11-25 (migration applied to Neon) |
| 3 | API core + auth | env loading (incl. Neon names), Prisma client, error shape, email (console/Gmail), Better Auth, session + verified-email guards, rate limits (client-IP fix) | ✅ approved 2026-11-25 |
| 4 | API library + uploads | presigned upload → finalize with real PDF page count / EPUB char counts, DRM + fake-file rejection, quotas, download links, rename, delete, account deletion, cleanup job, moderation scripts | ✅ approved 2026-11-25 |
| 5 | Web foundation + auth pages | paper/ink theme, fonts, landing, sign-in, sign-up (ToS), forgot/reset password, terms draft, 404 | ✅ approved 2026-11-27 |
| 6 | Web library + settings | app shell, typographic covers, upload dialog with progress, edit/delete dialogs, usage meter, verify-email notice, settings (change password, delete account) | ✅ approved 2026-11-27 |
| — | M1 wrap | CI workflow (`.github/workflows/ci.yml`); Playwright smoke (`apps/web/e2e/`); library `instant = false` | ✅ 2026-11-27 |

### Later milestones (D013)

| Milestone | What | Status |
|---|---|---|
| 2 | Full PDF + EPUB readers (`/read/[id]`, FAB, restore progress; Pages ↔ Scroll; Read ↔ Skim) | ✅ 2026-11-27 |
| 3 | Annotations, progress/sessions, paper log, IdempotencyRecord | ✅ approved 2026-11-28 |
| 4 | Devices + multi-device sync (change-counter cursor, other-device banner) | ✅ approved 2026-12-01 |
| 5 | Webhooks (API keys deferred post-V1, D098) | ✅ approved 2026-12-06 |
| 6 | Showcase (catalog deferred; highlights private) | ✅ approved 2026-12-08 |
| 7 | PWA install shell (no offline books) | ✅ approved 2026-12-08 |
| Final | Legal pages outline + security review | 🟡 written 2026-12-08 |

---

## 3. Verification log

| Date | Check | Result |
|---|---|---|
| 2026-11-25 | `npm run typecheck` (api + web) | ✅ clean |
| 2026-11-25 | `npm run lint` (api + web) | ✅ clean |
| 2026-11-25 | `npm test` — API unit tests (char-count rule, EPUB parse/DRM, PDF page count, limits) | ✅ 18/18 |
| 2026-11-25 | `npm run build` (api `tsc` + `next build`) | ✅ |
| 2026-11-25 | `prisma migrate deploy` → Neon `production` branch | ✅ `20261125000000_init` applied |
| 2026-11-25 | Bucket CORS set (`npm run storage:cors -w api`) | ✅ PUT/GET/HEAD from `http://localhost:3000` |
| 2026-11-25 | End-to-end test vs real Neon, through the web proxy (sign-up → email gate → verify → PDF + EPUB upload → CORS preflight → fake file rejected → download matches → rename → 404 on other id → delete book → wrong-password refused → delete account → files gone → signed out) | ✅ 29/29 checks; DB left empty afterwards |

| 2026-11-25 | After the client-IP fix: E2E again + login rate-limit test (6 sign-ins, each with a different fake `X-Forwarded-For`) | ✅ 29/29; fake IPs got 429 (no fresh attempts); no IP or SSL warnings in the API log |

| 2026-11-25 | Module 4 extras vs Neon: `admin:remove-book` (row + file deleted, record saved), `admin:disable-user` (sessions gone, sign-in → `ACCOUNT_DISABLED`), `admin:enable-user`, cleanup job (expired upload removed, failed delete retried) | ✅ 14/14; test account + its records removed |
| 2026-11-25 | Human: `npm run dev`, signed up and confirmed email in the browser | ✅ (after the `tsx watch` fix) |
| 2026-11-25 | Module 5 visual check in the built-in browser: landing, sign-up, sign-in, reset (no token), terms, 404 — light + dark, 1280px + 375px | ✅ after 2 fixes: sign-up terms sentence split by shadcn `Label` flex (now `block`); cover titles chopped mid-word (now sized to fit the longest word; landing samples use short-word titles) |
| 2026-11-27 | Modules 5–6 human-approved; Playwright public smoke (`npm run test:e2e -w web`) | ✅ 5/5 |
| 2026-11-27 | CI workflow stub added (`.github/workflows/ci.yml`) | ✅ written (runs on GitHub when repo is connected) |
| 2026-11-27 | M2: `ReadingProgress` migrations applied on Neon; progress unit tests; `typecheck`/`lint` after reader fixes | ✅ migrations + 26 API tests; web typecheck/lint re-run after fixes |
| 2026-11-27 | M3: annotations migration applied; IdempotencyRecord + CRUD + sessions + offline-log + reader UI | 🟡 written (verify in browser) |
| 2026-11-28 | Web unit tests (`npm run test -w web`) — EPUB theme/retint/replaceCss guard, progress helpers, PDF scroll window | ✅ 18/18 |
| 2026-11-28 | M4 migration `20261128000000_m4_devices_sync` applied; typecheck api+web; api+web unit tests | ✅ migrate + typecheck; tests green |
| 2026-12-01 | M5 migration `20261201000000_m5_webhooks_api_keys` applied; HMAC/SSRF/crypto unit tests; typecheck + lint api+web | ✅ migrate + 43 api tests; typecheck/lint clean |
| 2026-12-05 | Personal API keys deferred (D098): removed routes/UI/bearer; webhooks session-only; docs amended | ✅ typecheck + lint clean |
| 2026-12-06 | Human: M5 webhooks verified (Beeceptor Send test + intentional Save progress → real `progress.updated`) | ✅ approved; M6 not started |
| 2026-12-06 | M6 showcase: migration applied; username unit tests; typecheck + lint; Settings + `/u/:username` | ✅ migrate + 4 username tests; typecheck/lint clean |
| 2026-12-08 | Strip stale code: dead `api-keys` service, API-key helpers, `Highlight.showcasePublic` (D006) | ✅ migrate + api typecheck; crypto/username tests |
| 2026-12-08 | M6 audit (verifier): code OK; fixed stale highlight-checkbox docs; human OK → M7 | ✅ approved; M7 started |
| 2026-12-08 | M7 PWA: manifest, icons 192/512, network-only SW, Settings install copy | ✅ web typecheck + lint clean |
| 2026-12-08 | Pre-push CI mirror: `typecheck` + `lint` + `npm test` (api 46 + web 39) | ✅ all green; agent will not push |
| 2026-12-08 | Final pass: `/privacy`, `/report`, terms refresh, LEGAL.md, SECURITY checklist | ✅ web typecheck + lint clean |
| 2026-12-08 | Oxlint migration: enabled autofixable rules; kept reader/shadcn/type-boundary rules off with reasons |
| 2026-12-08 | Oxlint baseline: `@cloudflare/oxlint-config` + temporary rule disables; `npm run lint` | ✅ passing |
| 2026-12-08 | Group A cleanup (deslop + thermo review on reader / extract / books route): shared progress select, annotation mutation helper, typed highlight guards, dead branches removed | ✅ typecheck + lint; api 46 + web 39 tests green |
| 2026-12-08 | Group B cleanup (reader): scroll-owner cache in EPUB reader, one PDF scroll driver, one owned-book helper, annotations panel split per tab, shared chapter-length helper | ✅ typecheck + lint; api 46 + web 39 tests green |
| 2026-12-08 | Group C cleanup (reader): EPUB rendition adapter + restore pipeline extracted, PDF scroll virtualization, shared annotations hook, char-count parity test | ✅ typecheck + lint; api 46 + web 45 tests green |
| 2026-12-08 | Google-only auth (D103): typecheck + lint; api 66 + web 56 unit; Playwright smoke + google-auth 11/11 | ✅ green |
| 2026-12-08 | Real Google OAuth wiring: social sign-in returns live `accounts.google.com` URL (Express + Next rewrite); Google serves consent page | ✅ verified; human consent click still to be done |
| 2026-12-08 | Reader key fixes + device-race fix: typecheck, lint, api 66 + web 64 unit, Playwright 11/11 | ✅ green |
| 2026-12-08 | CI Playwright flake: `/settings` heading assertion got the default 5s on a cold dev server; raised that one wait to 15s | ✅ rerun of same commit green |
| 2026-12-09 | PR #8 merged. Beta deploy prep: `render.yaml` (API on Render Free) + DEPLOYMENT.md section for the chosen free stack (Neon Postgres, Cloudflare R2 files, Vercel web) | ⏳ configs written; deployment needs owner accounts/secrets |
| 2026-12-10 | UI redesign pass 2 (impeccable critique): auth book with tighter left plate, larger type, single-tone binding seam, Back to home link; landing rebuilt around one open-book passage with highlight and note, three plain pillars, shelf row, final CTA; 404 copy. Checks: typecheck, oxlint, impeccable detect (0 findings on changed files), Playwright 11/11, 64 unit tests; reader docked annotations panel verified against mocked API (stays open after jump) at 1440px and sheet at 390px | ✅ green; not yet reviewed by owner |
| 2026-12-10 | UI redesign pass 3 (de-boxed): removed card frames, borders, and outlined controls from landing and auth; pill buttons; auth book uses paper shadow only, mobile has no page surface; text uses theme tokens. Checks: typecheck, oxlint, impeccable detect (0 findings), Playwright 11/11 (one settings test was flaky on cold compile and passes on rerun) | ✅ green; not yet reviewed by owner |
| 2026-12-10 | Settings reference: real reading defaults wired to the reader (global + per-book override), real account/showcase/devices/webhooks retained, appearance uses saved theme, collapsed integrations disclosure, restrained danger zone. Checks: web typecheck/lint, 69 web unit tests, Playwright 23/23 (5 new Settings tests), 375/768/1024/1440 both themes | ✅ green; not committed or deployed; owner review pending |

| 2026-12-18 | Cleanup & quality pass: baseline then post-change `typecheck` + `oxlint` + `npm test` (api 77 + web 78) + `build` | ✅ green before and after; dead files/exports removed; public routes 200 in `next dev` with no log errors |

Not verified yet: a human completing Google consent and landing signed in (needs a real Google account in the browser); full browser click-through of upload → open reader → save/restore; cleanup job on its 5-minute timer.

---

## 4. Infrastructure and accounts (set up)

| What | Details |
|---|---|
| Neon project | `book-reading`, region **aws-ap-southeast-1 (Singapore)**. Org/project IDs live in the gitignored `.neon` file |
| Neon branch in use | `production` (used for development for now — D100; D099 planned separate `dev`/`test` branches) |
| Postgres | database `neondb`; app uses the **pooled** URL, migrations use the direct URL |
| Object storage | bucket **`books`**, **private**, declared in `neon.ts`; CORS allows `http://localhost:3000` |
| `neon.ts` | declares Postgres + bucket `books`; Neon Auth **off** (we use Better Auth, D039); new non-default branches get a 7-day TTL |
| Authentication/email | Email/password + Google via Better Auth (D106; amends D103); OAuth credentials/callback setup pending; no SMTP / no password-reset email. Support/abuse contact handled manually |
| Hosting | Not deployed yet (D076, P001) |

### Env files (names only — all gitignored)

| File | Written by | Variables |
|---|---|---|
| `.env.local` (repo root) | `neon deploy` / `neon env pull` | `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `NEON_BRANCH`, `NEON_BRANCH_ID`, `NEON_FUNCTION_HOST_SUFFIX`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION` |
| `apps/api/.env` | agent (2026-11-25), secret generated locally | `NODE_ENV`, `PORT`, `WEB_ORIGIN`, `TRUST_PROXY`, `BETTER_AUTH_SECRET`, `S3_BUCKET`, `S3_FORCE_PATH_STYLE`, `JOBS_ENABLED` |
| `apps/web/.env.local` | copied from `.env.example` | `API_URL`, `NEXT_PUBLIC_APP_URL` |

The API maps Neon's names onto its own (`apps/api/src/load-env.ts`): `DATABASE_URL_UNPOOLED→DIRECT_URL`, `AWS_*→S3_*`.

---

## 5. Installed tooling

### On this PC

| Tool | Version / scope | Notes |
|---|---|---|
| Node.js / npm | 24.18.0 / 11.16.0 | `.nvmrc` pins 24 |
| Neon CLI (`neon`) | 9.9.9, global npm | Signed in (profile `DEFAULT`) on 2026-11-25 |
| Neon plugin (skills + MCP) | user level — Claude Code, Claude Desktop, Codex, Cursor, Grok Build, VS Code | Installed by `neon init -y` |
| Neon agent skills | user level: `neon`, `neon-postgres`, `neon-object-storage`, `neon-auth`, `neon-functions`, `neon-ai-gateway`, `neon-realtime` | `neon skills status --global` → all up to date (2026-11-25) |
| Neon MCP server | Claude Code via plugin (`plugin:neon:neon`, **needs OAuth sign-in via `/mcp`** to use); also written into Zed, opencode, Gemini CLI, Antigravity, Pi configs by `neon init` | Optional — the signed-in CLI covers what we need |
| Playwright browsers | Install with `npx playwright install chromium` from `apps/web` | Used by `npm run test:e2e` |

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

## 6. Known issues and warnings

| Issue | Impact | Plan |
|---|---|---|
| ~~EPUB light theme wiped publisher backgrounds; PDF scroll showed empty dashed shells~~ | **Fixed 2026-11-28:** light = original; dark/sepia flip paper + neutral ink only (accent colors kept); PDF scroll ±5 + paper placeholders | Covered by `apps/web/tests/epub-theme.test.ts` + `pdf-scroll.test.ts` |
| ~~PDF scroll: chrome at mid-book but only empty “Page 1/2/3” shells~~ | **Fixed 2026-11-28:** scroll-to-saved-page on PDF ready + mount pages near viewport (not only around `page` state) | Reopen a PDF mid-book in Scroll mode |
| ~~EPUB intermittent blank beige host~~ | **Fixed 2026-11-28 (again):** skip resize during open (epub.js #1384); usable min host size; `scrolled-doc` instead of flaky continuous; rediscover if `.epub-container` empty | Hard-refresh EPUB; unload Permissions-Policy noise is harmless |
| ~~EPUB same-chapter scroll never saved / reload snaps back~~ | **Fixed 2026-11-28:** bind publisher inner overflow scroller (not only stage); gate autosave during open so top-of-chapter relocated can't clobber CFI; restore = re-display CFI + scroll by charOffset after layout | Hard-refresh → scroll mid-chapter → wait for Saved → reload must land later |
| ~~epubjs `replaceCss` TypeError / `META-INF/container.xml` 404 on remount~~ | **Fixed 2026-11-28:** `safeDestroyEpubBook` stubs `load`/`request`/`replaceCss` before destroy; open with `openAs: "binary"` | Covered by `safeDestroyEpubBook` unit tests; unload Permissions-Policy noise from epubjs is harmless |
| ~~Better Auth couldn't determine the client IP behind the Next.js proxy; clients could fake `X-Forwarded-For`~~ | **Fixed 2026-11-25 (module 3):** `proxy.ts` strips client `X-Forwarded-For` on `/api` (kept on Vercel); Express resolves one IP and passes it as `x-client-ip` to Better Auth | Verified: faked IPs share the real client's 5/min login limit (429 + retry-after) |
| ~~"You reached … on Android" banner on a single-device account; duplicate Device rows~~ | **Fixed 2026-12-08:** the app-shell devices query and the reader sync poll both called `ensureDeviceRegistered` before either stored an id, so two POSTs created two Device rows for one browser; the poll then matched the *other* row and blamed the user's own page turns. Registration is now a single shared in-flight request, and the poll skips the banner until the self device id is known or when a row has no attribution (`use-sync-poll.ts`) | Covered by `apps/web/tests/device-registration.test.ts`; the duplicate row created during testing was deleted (all Device relations are `onDelete: SetNull`) |
| ~~Arrow keys did nothing in the readers' Scroll mode~~ | **Fixed 2026-12-08:** the key handler returned early unless mode was `pages`, and EPUB keys pressed inside the book iframe never bubbled to the window listener. Arrow/Page/Home/End now scroll the stage (PDF) or the chapter's real scroller (EPUB), and the iframe gets its own `keydown` handler | Covered by `apps/web/tests/reader-keys.test.ts`; shared logic in `components/reader/reader-keys.ts` |
| ~~Google sign-in failed locally with `{"message":"Invalid origin","code":"INVALID_ORIGIN"}`~~ | **Fixed 2026-12-10:** a duplicated `WEB_ORIGIN` in `apps/api/.env` (last value wins in dotenv) pointed the local API at the Vercel URL, so Better Auth's origin check rejected `http://localhost:3000`. `env.ts` now normalizes `WEB_ORIGIN` to a bare origin, and only one `WEB_ORIGIN` line remains active in `.env` | Restart the API after editing `.env` (`node --watch` does not watch env files), then sign in from `http://localhost:3000` — `http://127.0.0.1:3000` is a different origin and is still rejected by design |
| ~~`pg` SSL-mode notice for `sslmode=require`~~ | **Fixed 2026-11-25:** `db.ts` asks for `verify-full` explicitly (same secure behaviour) | — |
| ~~`npm run dev`: API never started (`tsx watch` hung silently on this PC; web showed `ECONNREFUSED :4000`)~~ | **Fixed 2026-11-25:** API `dev` script is now `node --watch --import tsx src/index.ts` (Node's own watcher + tsx loader) | Verified: starts in ~2 s, restarts on file change. One-shot `tsx scripts/…` commands still work |
| ~~Dev console: Next.js 16 instant-nav warning for `/library`~~ | **Fixed 2026-11-27:** `export const instant = false` on library page | — |
| **Production:** Express will be reachable directly on its own host, where a caller can send a fake `X-Forwarded-For`; and the Next rewrite target is fixed at **build time** | Rate limits could be dodged by calling Express directly; wrong `API_URL` at build breaks `/api` | At deploy (P001): set `API_URL` at build, set `TRUST_PROXY` to the real hop count, and add a shared secret header from Next → Express (or block direct access) |
| npm 11 held back install scripts for `prisma`, `@prisma/engines`, `esbuild` | None so far | If Prisma complains: `npm approve-scripts prisma @prisma/engines` |
| Project lives in OneDrive | npm installs can hit EPERM/ENOTEMPTY while OneDrive syncs | Pause OneDrive sync and retry; never run two installs at once |
| Neon free plan: 5 GB object storage, 5 GB/month egress, 1 GB Postgres | Fine for development; egress is tight for a public launch | Choose production storage at deploy (P001) |
| Development uses Neon's `production` branch | Dev data mixes with future prod data | Create a `dev` branch before deploying (`neon checkout dev --create`) |

---

## 7. How to run

```bash
npm install                    # repo root
npm run db:deploy -w api       # apply migrations to the linked Neon branch
npm run dev                    # api :4000 + web :3000
npm run typecheck && npm run lint && npm test
neon deploy                    # re-apply neon.ts and re-pull Neon env into .env.local
npm run storage:cors -w api    # (re)apply bucket CORS
```

## Round 5 UI, EPUB covers, SEO foundation — 2026-12-24 (branch `feat/round5-ui`, uncommitted)

Built:
- **UI restyle** from Doop canvas `-HkEGUxP55`: ink-blue `r5-*` tokens, Geist, desktop top bar and mobile dock, landing, auth, library (filter tabs and sort, client-side), Home, Analytics, Settings, public shelf, legal, both readers, not-found, and new `error.tsx` / `global-error.tsx`. Local specs: `.agents/round5-specs/`.
- **Removed on purpose:** the Library "Jump back in" cards. "Log reading" is kept.
- **Sign out on small screens:** Settings → Account (the account menu is desktop-only).
- **D033 EPUB covers:** extracted at finalize (JPEG/PNG/GIF/WebP, max 2 MB, padded files rejected), stored privately, deleted with the book or account. `GET /api/v1/books/:id/cover-url` (owner only) and `hasCover` on books. Existing books get no cover (no backfill). PDFs use typographic covers.
- **D112 custom covers:** Edit details has Upload cover / Change cover / Remove cover (JPG, PNG or WebP, max 2 MB, checked in the browser and by magic bytes on the API). `PUT` / `DELETE /api/v1/books/:id/cover` (raw body through the web origin; no presigned PUT, so no bucket CORS change). Random key per cover so replaced covers are never served stale. Cover bytes (uploaded and extracted) now count toward the 250 MB quota via the new `Book.coverByteSize` column. Public showcase still shows typographic covers only.
- **Orphan fix:** account deletion now also sweeps every object under `users/<userId>/` after the User row is deleted (`sweepUserObjects`, paginated `listObjectKeys`). Cover writes lock the user row and delete their own object if the book or account is gone; finalize deletes the file when its pending row vanished (expired or account deleted).
- **D104 SEO:** `robots.ts`, `sitemap.ts`, canonical/Open Graph metadata; app, reader and `/u/*` are noindex. Origin comes from `NEXT_PUBLIC_APP_URL`. No new keywords.

Verified: typecheck, lint, build; API tests 118 passed / 10 skipped; web tests 100/100; Playwright 51/51 against the production build. Against the dev server some tests time out on first-compile page loads.

Not verified: signed-in pages by eye, cover upload and display against real storage, real touch devices.

**Owner action:** apply migration `20261224000000_d112_cover_byte_size` with `npm run db:migrate -w api` (adds `Book.coverByteSize`; the API's book queries fail until it is applied). Covers extracted before it count as 0 bytes.

Known gaps:
- Fixed: a browser that finishes a presigned book PUT after its account was deleted no longer leaves the file behind. Account deletion queues a `users/<id>/` row in `PendingObjectDelete` that the cleanup job runs 30 minutes later (`ACCOUNT_RESWEEP_DELAY_MS`: pending-upload TTL plus a margin, after every upload link has expired), sweeping that exact prefix, with backoff if storage is down. Test: `apps/api/tests/account-sweep.test.ts`.
- Cover upload not verified against real storage or in the browser by eye (API tests mock storage).
- Not built from the mockups: routed mobile Settings sub-pages (the PDF thumbnail strip is now built, see Snapshot).
