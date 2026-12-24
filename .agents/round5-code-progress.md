STATUS: done — 2026-12-24 04:44 IST — NEXT: owner reviews feat/round5-ui in the browser and decides NEEDS APPROVAL items (nothing committed)

# Round 5 code progress

- Branch: `feat/round5-ui` (created from clean `polish/home-analytics` @ 0a47b36; D110 work is committed there, tree was clean)
- Deadline: 07:30 Asia/Kolkata, then pause.
- Doop auth: OK (get_profile succeeded).

## Waves
| Wave | State | Provider | Checks |
|---|---|---|---|
| 1 Preflight | done — 10 spec files in .agents/round5-specs/ | Opus + Haiku 5.5 | — |
| Stage 1 tokens/shell/primitives | done (top bar + pill nav + mobile dock; ui/* restyled; Geist) | Antigravity gemini-helium | web lint+typecheck ok |
| A Landing + Auth | done (R5AuthBook restyle, landing sections, mobile menu sheet, disabled copy w/o Contact support — Opus also fixed API ACCOUNT_DISABLED message) | Antigravity gemini-helium | web lint+typecheck ok |
| B Library + dialogs | done (filter tabs All/Reading/Not started/Finished, client sort, typographic + extracted covers, resume cards removed) | Antigravity gemini-helium | web lint+typecheck ok |
| C Home + Analytics | done | Antigravity gemini-helium | web lint ok; tests 100/100 |
| D Settings + Public shelf + Legal | done (mobile settings stays single-page anchored; legal text unchanged) | Antigravity gemini-helium | web lint+typecheck ok |
| E Readers + states | done (reader.css/panels/toolbar, night bars dark, error.tsx + global-error.tsx new; omitted: PDF thumbnail strip, duplicate Display-panel controls) | Codex (partial) → Antigravity helium | web lint+typecheck ok; tests 100/100 |
| F D033 EPUB cover extraction | API done (`GET /books/:id/cover-url`, `hasCover`, delete/cleanup); web cover display in Wave B | Codex gpt-6.1-terra medium | api typecheck+lint ok; tests 117 pass/10 skip |
| G D104 SEO foundation | done; Opus added `metadataBase` to layout.tsx. Opus: removed `/u/` from robots disallow so noindex is seen | OpenCode deepseek-v4.1-flash-free | web lint+typecheck ok |
| Final QA | done | Sonnet 5.6 orchestrator; review by Claude Opus 5.5 | typecheck/lint/build ok; api 118 pass/10 skip; web 100/100; e2e 51/51 (prod build) |

## EXHAUSTED providers
(none)

## Conflicts with DECISIONS.md (flagged in preflight)
- D104/D105 say orange `#F0944F` + Literata/Source Sans 3; Round 5 canvas is ink-blue + Geist with `r5-*` tokens. Owner memory says the canvas guide wins over the repo SKILL.md. Implementing the canvas look; a new decision entry (D111) recording the Round 5 look should be approved by the owner.
- Mockup omits Log reading; live app keeps paper-log behavior (owner guardrail).
- Cover upload (owner decision 13): no cover-upload API exists (`coverStorageKey` only set server-side). Control NOT shown → NEEDS APPROVAL.
- Library filter tabs + sort: `GET /books` already returns `format`, `percentComplete`, `progressUpdatedAt`, title/author → implement client-side, no new API fields.

## NEEDS APPROVAL
1. Custom cover upload backend (owner decision 13 "Upload cover / Change cover").
2. Record Round 5 visual identity as a decision (supersedes D104 palette / D105 fonts).

## Review findings (Opus 5.5)
- Fixed: no sign-out below 1024px (added in Settings → Account).
- Fixed: padded EPUB cover could use storage outside quota (2 MB cap + unpack-ratio check).
- Open (low): account deletion during finalize can orphan one cover object.

## Spec open questions (from 00-index.md)
- Landing still shows illustrative Jump back in / R5Resume: owner removed them from Library only → keep on landing as illustration.
- Sort option labels not drawn (button says "Last read") → use Last read / Title / Author, client-side.
- Account menu not drawn → keep existing items only.

## Notes
- IST = UTC+5:30 (Git Bash ignores TZ); earlier status-line times were inaccurate.
- FOLLOW-UP: apps/web/e2e/library.spec.ts needs selector/copy updates (no Continue reading region, Retry→Try again, mobile dock replaces Open menu) — do in Final QA.
- Orchestrator model switched from Opus 5.5 to Sonnet 5.6 mid-run (harness); final review will be delegated to Opus 5.5.
- Delegates on Windows convert LF→CRLF; Opus restores LF after each wave (loop over `git diff --name-only`).

## BLOCKERS
(none)
