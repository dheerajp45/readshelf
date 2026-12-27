# File structure

Proposed monorepo layout when implementation starts. Adjust names slightly if needed; keep **apps separated** (Next vs Express).

Best outside OneDrive, in a path without spaces (e.g. `C:\dev\book-reading`) — D096.

```
book-reading/
├── README.md
├── .gitignore
├── .nvmrc                   # pinned Node LTS (D096)
├── package.json             # npm workspaces: apps/* (D096)
├── neon.ts                  # Neon infrastructure as code: Postgres + private bucket `books` (D100)
├── .neon                    # linked Neon org/project/branch (gitignored)
├── .env.local               # Neon env pulled by `neon deploy` (gitignored, D100)
├── oxlint/prettier config   # Oxlint (`@cloudflare/oxlint-config`) + Prettier (D096 tooling slot)
├── docs/                    # committed design docs (this folder)
├── apps/
│   ├── web/                 # Next.js UI + PWA + readers
│   │   ├── src/app/         # routes: home, library, highlights, analytics, read/[id], settings, u/[username]
│   │   ├── src/components/
│   │   ├── src/lib/         # API client, save-status, etc.
│   │   ├── public/
│   │   ├── e2e/             # Playwright smoke tests (D096)
│   │   └── next.config.ts   # /api rewrite → Express (D080)
│   └── api/                 # Express 5 + Better Auth + Prisma
│       ├── src/
│       │   ├── routes/
│       │   ├── services/    # progress rules, upload finalize, webhook signer, account delete
│       │   ├── jobs/        # outbox delivery, clean-up of uploads and old rows
│       │   └── index.ts
│       ├── .env.example     # API settings (names only); src/load-env.ts also reads the root .env.local
│       ├── scripts/         # owner-only admin scripts (D097) + setup-bucket-cors
│       ├── prisma/
│       │   └── schema.prisma
│       └── tests/           # Vitest unit + integration (D096)
├── packages/                # optional later shared types only
└── .github/workflows/       # CI (D075)
```

## Responsibilities

| Area | Owns |
|---|---|
| `apps/web` | UI, PDF.js, epub.js, FAB, save status, sync banner, PWA manifest |
| `apps/api` | Auth, REST, Prisma, presign, sync, outbox worker, account deletion |
| `apps/api/scripts` | Owner-only moderation scripts; never run by agents against production (D097) |
| `docs/` | Decisions and contracts — agents read first |

## Coding rule reminder

Milestone-sized code is allowed (D079): deliver one coherent milestone slice at a time, then explain folders, modules, and data flow. See RULES.md §3.
