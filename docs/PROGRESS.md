# Progress

Where we are and the exact next step. **Detailed tracker: [STATUS.md](STATUS.md).**

## Current

- **Phase:** Coding. **Milestone 4 in progress** — devices + sync poll
- **Status:** Milestone 3 human-approved 2026-11-28
- **Blocked:** Nothing
- **Last updated:** 2026-11-28

## Completed

- [x] Phases 1–12 design
- [x] Milestone 1 (+ CI/smoke)
- [x] Product name → Readshelf (D101)
- [x] Milestone 2 readers + progress
- [x] Milestone 3 annotations + sessions + paper log + idempotency (approved)

## Milestone 4 — modules

| # | Module | Status |
|---|---|---|
| 1 | Schema: Device, syncVersion + counter, lastDeviceId, ReadingSettings | 🟡 written |
| 2 | Bump syncVersion on synced writes; GET `/sync?since=N` | 🟡 written |
| 3 | Device register/list/rename/revoke APIs + client device id | 🟡 written |
| 4 | Reader poll + D092 other-device banner; settings devices list | 🟡 written |

## Next exact step

1. Human reviews Milestone 4 (two browsers / devices: progress banner, annotations appear, Settings → Devices)
2. After OK → Milestone 5 (webhooks + API keys) or ask for fixes first

## Do not do yet

- Milestone 5+ unless asked
- Commit unless asked

## Agent handoff checklist

1. Read AGENTS.md → RULES → DECISIONS → PROGRESS → STATUS
2. Obey Next exact step only
