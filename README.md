# Readshelf

A personal ebook library and PDF/EPUB reader (**Readshelf**) with reading activity tracking, multi-device sync, webhooks, an optional public showcase, and a PWA install shell.

**Status:** Design complete (D001–D101). Coding milestones **1–7 approved**. Final pass: legal draft pages + security review (2026-12-08). Catalog and personal API keys are deferred. See [docs/PROGRESS.md](docs/PROGRESS.md).

## Docs (source of truth)

Anyone — including AI agents — should read these before changing the project:

1. [docs/RULES.md](docs/RULES.md) — how we work
2. [docs/PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md) — vision and V1 scope
3. [docs/DECISIONS.md](docs/DECISIONS.md) — locked decisions
4. [docs/ROADMAP.md](docs/ROADMAP.md) — phases
5. [docs/PROGRESS.md](docs/PROGRESS.md) — current status and next step
6. [docs/STATUS.md](docs/STATUS.md) — what's built, verified, installed
7. [docs/SECURITY.md](docs/SECURITY.md) — security baseline and review checklist
8. [docs/LEGAL.md](docs/LEGAL.md) — legal page outline + P007 launch checklist
9. [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md) — coding milestones
10. [AGENTS.md](AGENTS.md) — agent guide

More detail lives under `docs/` (flows, sync, webhooks, API, database, …).

## Run it locally

Needs Node 24 (see `.nvmrc`), the Neon CLI (`npm i -g neon`) and a Neon project with Postgres + Object Storage (see `neon.ts`).

1. `npm install` (repo root)
2. `neon login`, then `neon deploy` — pulls the Neon database + storage settings into the repo-root `.env.local`
3. Copy `apps/api/.env.example` → `apps/api/.env` and set `BETTER_AUTH_SECRET`, `S3_BUCKET=books`, `S3_FORCE_PATH_STYLE=true`
4. Copy `apps/web/.env.example` → `apps/web/.env.local` (optional: `NEXT_PUBLIC_ABUSE_EMAIL` for `/report`)
5. `npm run db:deploy -w api` — creates the tables; `npm run storage:cors -w api` — lets the browser upload to the bucket
6. `npm run dev` — API on http://localhost:4000, web on http://localhost:3000

Google is the only sign-in method. Configure `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` before testing login; see [Google setup and free beta guidance](docs/DEPLOYMENT.md). No SMTP is required.

Checks: `npm run typecheck`, `npm run lint`, `npm test`.

Open-source credits: [CREDITS.md](CREDITS.md).

## V1 (high level)

- Upload and read personal PDF/EPUB books in the browser
- Highlights, bookmarks, notes, progress, manual offline reading log
- Sync across devices; webhooks for your own HTTPS endpoints
- Optional public showcase (`/u/username`) — books + progress only
- Installable PWA shell (no offline book file cache)

**Deferred:** free/public-domain catalog browse; personal API keys (D098).

Native mobile (Expo) and deep offline-first sync come later. Desktop stays web/PWA.

## License / content

Users may only upload files they have the right to store. Uploaded books are private to the account owner. Terms, privacy, and report: `/terms`, `/privacy`, `/report` (see [docs/LEGAL.md](docs/LEGAL.md)).
