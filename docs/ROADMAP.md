# Roadmap

The 12 development phases. Do not skip discussions/decisions for a phase. Do not implement later-phase systems before their design is approved.

Delivery milestones inside V1 (see D013) cut across these phases. Phases are how we learn and decide; milestones are how we ship usable capability.

## Status legend

- `not_started` — not begun
- `in_discussion` — discussing / teaching / alternatives
- `decisions_pending` — waiting on human approval
- `documented` — decisions written; implementation not started
- `in_progress` — implementing, one milestone slice at a time
- `done` — phase goals met and reviewed

## Phase status

| Phase | Name | Status |
|---|---|---|
| 1 | Product Understanding | `done` |
| 2 | Reading Experience | `done` |
| 3 | File Management | `done` |
| 4 | Backend Fundamentals | `done` |
| 5 | Reading Activity Architecture | `done` |
| 6 | Cross-device Synchronization | `done` |
| 7 | Offline-first Architecture | `done` |
| 8 | Webhook System | `done` |
| 9 | Security | `done` |
| 10 | Multi-platform Architecture | `done` |
| 11 | Testing and Production | `done` |
| 12 | Final System Design | `done` |

## Phase 1 — Product Understanding

- Product vision and purpose
- Target users
- Core problems
- V1 scope vs deferred
- Functional and non-functional requirements
- Important product decisions recorded in DECISIONS.md

## Phase 2 — Reading Experience

- PDF vs EPUB internals
- PDF.js and epub.js
- Reader UI and navigation
- Themes, fonts, zoom, layout
- Highlights, annotations, bookmarks, notes
- Reading progress and history
- Total pages / location model
- Manual offline reading log UX

## Phase 3 — File Management

- Uploads, validation, security
- Object storage and presigned uploads
- Large-file handling under free-tier limits
- Metadata, delete/replace
- Quotas and size limits

## Phase 4 — Backend Fundamentals

- Client-server architecture
- REST API design
- Auth and authorization
- Database design, indexing, transactions
- Validation and errors

## Phase 5 — Reading Activity Architecture

- Events vs current state
- Activity modelling, payloads, storage
- Ordering, idempotency
- Manual offline log as an activity type

## Phase 6 — Cross-device Synchronization

- Device registration
- Progress / highlight / bookmark / note sync
- Real-time approach evaluation
- Conflict resolution and duplicate handling

## Phase 7 — Offline-first Architecture

- IndexedDB, Cache API, Service Workers
- Local queues, reconnect sync
- **V1 note:** deep offline reading sync deferred; revisit after online sync is solid

## Phase 8 — Webhook System

- Subscriptions, HTTP delivery
- Bearer token, HMAC-SHA256, replay protection
- Retries, backoff, delivery logs
- Outbox pattern
- Independence from activity persistence success path (delivery pipeline after commit)

## Phase 9 — Security

- File security, API security, sessions/tokens
- HMAC secret management
- Rate limiting, user isolation, validation
- ToS / takedown / India-facing launch posture

## Phase 10 — Multi-platform Architecture

- Shared backend
- Web/PWA vs future Android / iOS (desktop = PWA only, D071)
- Shared business logic vs platform readers

## Phase 11 — Testing and Production

- Unit / integration / e2e
- Sync and (later) offline tests
- Performance, logging, monitoring, deployment

## Phase 12 — Final System Design

- Consolidate architecture, schema, API, event/sync/webhook diagrams
- Technology selection lock
- Implementation documentation pack

## V1 delivery milestones (coding order)

1. Auth + personal library + upload/delete
2. Full PDF + EPUB readers
3. Annotations + progress/sessions + manual offline log (+ total pages)
4. Multi-device sync + conflicts
5. Public API + webhooks
6. Catalog + showcase
7. Basic PWA install shell

Each milestone is delivered as one coherent, reviewable slice (RULES.md §3 / D079) — never the whole product in one generation. IMPLEMENTATION.md breaks these milestones into coding steps (scaffold first, final review pass last; security protections ship inside each step — D090).
