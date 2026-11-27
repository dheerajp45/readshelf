# Progress

Where we are and the exact next step. **Detailed tracker: [STATUS.md](STATUS.md).**

## Current

- **Phase:** Design done. **Milestone 3 written** — awaiting human review
- **Status:** M2 accepted via “next”; annotations + sessions + paper log + idempotency coded
- **Blocked:** Nothing
- **Last updated:** 2026-11-27

## Completed

- [x] Phases 1–12 design
- [x] Milestone 1 (+ CI/smoke)
- [x] Product name → Readshelf (D101)
- [x] Milestone 2 readers + progress
- [x] Milestone 3 code written

## Milestone 3 — modules

| # | Module | Status |
|---|---|---|
| 1 | Schema: Highlight, Bookmark, Note, ReadingSession, OfflineLog, ActivityEvent, IdempotencyRecord | 🟡 written |
| 2 | Idempotency-Key middleware (D087) + 7-day TTL cleanup | 🟡 written |
| 3 | Annotation CRUD APIs + soft soft-delete | 🟡 written |
| 4 | Sessions start/end + paper log (D091 move-back) | 🟡 written |
| 5 | Reader UI: annotations panel, highlight/bookmark/note, log reading, sessions | 🟡 written |

## Next exact step

1. Human reviews Milestone 3 (highlight EPUB text, bookmark, note, log reading with move-back, reopen annotations)
2. After OK: **Milestone 4** (devices + sync poll) — or ask for fixes first

## Do not do yet

- Milestone 4+ unless asked
- Commit unless asked

## Agent handoff checklist

1. Read AGENTS.md → RULES → DECISIONS → PROGRESS → STATUS
2. Obey Next exact step only
