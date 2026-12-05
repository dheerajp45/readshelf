# Progress

Where we are and the exact next step. **Detailed tracker: [STATUS.md](STATUS.md).**

## Current

- **Phase:** Coding. **Milestone 5 in progress** — webhooks only (API keys deferred)
- **Status:** Milestone 4 human-approved 2026-12-01; D098 personal API keys deferred out of V1 (2026-12-05)
- **Blocked:** Nothing
- **Last updated:** 2026-12-05

## Completed

- [x] Phases 1–12 design
- [x] Milestone 1 (+ CI/smoke)
- [x] Product name → Readshelf (D101)
- [x] Milestone 2 readers + progress
- [x] Milestone 3 annotations + sessions + paper log + idempotency (approved)
- [x] Milestone 4 devices + sync poll (approved)

## Milestone 5 — modules

| # | Module | Status |
|---|---|---|
| 5a | Webhooks — outbox, HMAC, SSRF, worker, Integrations | 🟡 written |
| 5b | Public API keys (D098) | ⏸ deferred post-V1 — design kept; no UI/routes/bearer |

## Next exact step

1. Human reviews Milestone 5 (Settings → Integrations: add webhook, copy secret, send test)
2. After OK → Milestone 6 (catalog + showcase) or ask for fixes first
3. Personal API keys (D098) only if human asks later

## Do not do yet

- Milestone 6+ unless asked
- Commit unless asked

## Agent handoff checklist

1. Read AGENTS.md → RULES → DECISIONS → PROGRESS → STATUS
2. Obey Next exact step only
