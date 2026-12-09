# Project status — what's built, what's left, what's installed

**Purpose:** one place where any human or AI agent can see the real state of the project.
**Rule for agents:** update this file whenever you build, verify, install, or set up something. Never write secret
values here (passwords, keys, connection strings) — names and locations only.
**Related:** `PROGRESS.md` = the exact next step · `DECISIONS.md` = why things are the way they are · `CREDITS.md` = open-source we use.

_Last updated: 2026-12-08 (Google-only auth D103; checks green, PR raised)_

---

## 1. Snapshot

| Item | State |
|---|---|
| Design (12 phases) | Done — decisions through D103 |
| Product name | **Readshelf** (D101); repo/Neon project id may stay `book-reading` |
| Current milestone | **Final pass** 🟡 written — `/terms` `/privacy` `/report` + SECURITY (P007 waived) |
| Milestone 1–7 code | ✅ all approved |
| Final pass | 🟡 written 2026-12-08 — awaiting human review |
| Deferred | Catalog; personal API keys (D098); production deploy |
| Next | Owner Google OAuth credentials + real login; legal review; hosting/environment decisions |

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
| Authentication/email | Google-only via Better Auth (D103); OAuth credentials/callback setup pending; no SMTP. Support/abuse contact handled manually |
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
