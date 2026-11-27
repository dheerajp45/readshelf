# Readshelf

A personal ebook library and PDF/EPUB reader (**Readshelf**) with reading activity tracking, multi-device sync, a public developer API, and webhooks.

**Status:** All 12 design phases done (decisions D001–D099). Application code not started yet — waiting for "start implementing". See [docs/PROGRESS.md](docs/PROGRESS.md).

## Docs (source of truth)

Anyone — including AI agents — should read these before changing the project:

1. [docs/RULES.md](docs/RULES.md) — how we work
2. [docs/PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md) — vision and V1 scope
3. [docs/DECISIONS.md](docs/DECISIONS.md) — locked decisions
4. [docs/ROADMAP.md](docs/ROADMAP.md) — phases
5. [docs/PROGRESS.md](docs/PROGRESS.md) — current status and next step
   - [docs/STATUS.md](docs/STATUS.md) — what's built, verified, installed and set up (tracker for humans and agents)
6. [docs/MARKET_NOTES.md](docs/MARKET_NOTES.md) — similar apps and positioning
7. [docs/CONCEPTS.md](docs/CONCEPTS.md) — phase-wise glossary
8. [docs/FLOWS.md](docs/FLOWS.md) — upload, save, delete, and other flows
9. [docs/EVENTS.md](docs/EVENTS.md) — activity event types
10. [docs/SYNC.md](docs/SYNC.md) — cross-device sync behaviour
11. [docs/OFFLINE.md](docs/OFFLINE.md) — paper offline vs app offline
12. [docs/WEBHOOKS.md](docs/WEBHOOKS.md) — webhook delivery and security
13. [docs/SECURITY.md](docs/SECURITY.md) — security baseline and processes
14. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — system shape (web/PWA + Express)
15. [docs/DATABASE.md](docs/DATABASE.md) — entities
16. [docs/API.md](docs/API.md) — REST sketch
17. [docs/FILE_STRUCTURE.md](docs/FILE_STRUCTURE.md) — proposed folders
18. [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md) — coding milestones (after approve)
19. [docs/SKILLS.md](docs/SKILLS.md) — UI/backend/security skills (shadcn, Aceternity, …)


## Run it locally

Needs Node 24 (see `.nvmrc`), the Neon CLI (`npm i -g neon`) and a Neon project with Postgres + Object Storage (see `neon.ts`).

1. `npm install` (repo root)
2. `neon login`, then `neon deploy` — pulls the Neon database + storage settings into the repo-root `.env.local`
3. Copy `apps/api/.env.example` → `apps/api/.env` and set `BETTER_AUTH_SECRET`, `S3_BUCKET=books`, `S3_FORCE_PATH_STYLE=true`
4. Copy `apps/web/.env.example` → `apps/web/.env.local`
5. `npm run db:deploy -w api` — creates the tables; `npm run storage:cors -w api` — lets the browser upload to the bucket
6. `npm run dev` — API on http://localhost:4000, web on http://localhost:3000

Email links (verify / reset) print in the API terminal during development.

Checks: `npm run typecheck`, `npm run lint`, `npm test`.

Agents: start with [AGENTS.md](AGENTS.md). Open-source credits: [CREDITS.md](CREDITS.md).

## V1 (high level)

- Upload and read personal PDF/EPUB books in the browser
- Highlights, bookmarks, notes, progress, manual offline reading log
- Sync across devices
- Public API + webhooks
- Free/public-domain catalog + optional public showcase

Native mobile apps (Expo) and deep offline-first sync come later. Desktop stays web/PWA — no separate desktop app is planned.

## License / content

Users may only upload files they have the right to store. Uploaded books are private to the account owner. Terms of Service and a takedown process will be published before public launch.
