STATUS: done — 2026-12-24 15:30 IST — NEXT: owner runs `npm run db:migrate -w api`, then reviews locally; nothing committed

# Round 5b — owner feedback pass (branch feat/round5-ui, uncommitted)

Owner asks (2026-12-24 ~10:00 IST): Claude use allowed freely now; max 2 delegates; no commits.

| # | Task | State | Provider |
|---|---|---|---|
| D | Decisions D111 (look), D112 (cover upload), D113 (Home/Analytics split + one scoped search) | done (Opus orchestrator) | — |
| T1 | D112 custom cover upload (PUT/DELETE /books/:id/cover, direct body ≤2 MB) + orphan fix (afterDelete prefix sweep) | done; api 148 pass/10 skip; MIGRATION `20261224000000_d112_cover_byte_size` NOT applied — owner runs `npm run db:migrate -w api` | Claude Opus 5.5 high |
| T2 | Paper "Log reading" flow: date field (account tz), Library passes current place + invalidation, dialog resets on open, EPUB move-back, reader jumps after log | done; 13 new API tests; e2e 23/23 incl. new log-reading.spec.ts | Claude Opus 5.5 high |
| T3 | One scoped search (context + ?q=, Ctrl K everywhere, Home/Analytics Enter → /library?q=), selected-state contrast app-wide, sort check + localStorage, landing menu focus | done; web 107 tests; e2e 36/36 | Claude Sonnet 5.6 high |
| T4 | Home = Continue reading + this-week card; Analytics = full totals/heatmap/day/book progress | done; web 107 tests; e2e 22/22 | Claude Opus 5.5 high |
| T5a | PDF Contents Outline/Pages tabs, virtualized lazy thumbnails, LRU 150 | done; reader e2e 13/13 | Claude Opus 5.5 high |
| T5b | Routed mobile Settings sub-pages (/settings/[section], back bar, deep links both ways) | done; e2e 21/21; Opus pointed Connect Google return to /settings/account | Claude Sonnet 5.6 high |
| T6 | SKILL.md + PRODUCT.md updated to Round 5 (D111) | done | OpenCode deepseek free |
| T7 | Delayed second account sweep (presigned PUT landing after deletion): queued `users/<id>/` PendingObjectDelete row, cleanup job sweeps it after 30 min | done; api 153 pass/10 skip; test apps/api/tests/account-sweep.test.ts | Opus 5.5 (self) |
| QA | done: typecheck/lint/build ok; api 149/10 skip; web 122; e2e 72/72 (prod build). Final Opus review: 3 findings (thumbnail page.cleanup, paper-log move-back race, deleteBook lock) fixed by Sonnet 5.6 | done | Claude Opus 5.5 review, Sonnet 5.6 fixes |

Deferred by owner: NEXT_PUBLIC_APP_URL for deploy ("after we do good in local").
