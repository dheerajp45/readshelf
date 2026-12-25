# Architecture

High-level system shape from approved decisions (Phase 12 consolidation).

## Doc map

| Doc | Contents |
|---|---|
| DATABASE.md | Entities & relationships |
| API.md | REST sketch |
| EVENTS.md | Activity event types |
| SYNC.md | Cross-device rules |
| WEBHOOKS.md | Outbox delivery |
| OFFLINE.md | Paper vs app offline |
| SECURITY.md | Security baseline |
| FILE_STRUCTURE.md | Proposed repo layout |
| IMPLEMENTATION.md | Milestone coding order |

## V1 runtime

```
┌─────────────────────────┐
│  Next.js (Web + PWA)    │  UI, SSR, shadcn + selective Aceternity
│  PDF.js + epub.js       │
└───────────┬─────────────┘
            │ HTTPS JSON — browser → /api on web origin,
            │ Next.js rewrite → Express (D080); scripts use
            │ the same /api/v1 URL with a bearer API key (D098)
            ▼
┌─────────────────────────┐
│  Express (Node)         │  REST, Better Auth, business rules
│  Prisma                 │
└───────┬─────────┬───────┘
        │         │
        ▼         ▼
┌──────────┐  ┌────────────────┐
│ Postgres │  │ S3-compatible  │  books (private objects)
│ + outbox │  │ cloud bucket   │
└──────────┘  └────────────────┘
        │
        ▼
┌─────────────────────────┐
│ Webhook worker          │  delivers outbox → user HTTPS endpoints
│ (inside Express, D089)  │  + pending-upload cleanup (D088)
└─────────────────────────┘
```

**Authentication (D106, D117):** Better Auth. New accounts use Google; password sign-in works for accounts that have one. No SMTP. Owner handles support/abuse email manually. Setup and free-tier job/environment guidance: [DEPLOYMENT.md](DEPLOYMENT.md).

**Moderation:** owner-only CLI scripts in `apps/api/scripts` (remove book, disable user) talk to the same Postgres + storage and write `ModerationAction` records — no admin UI in V1 (D097).

**Local dev:** no Docker — Postgres is a Neon free-tier dev branch, files go to a cloud S3-compatible dev bucket (from step 1b); npm workspaces hold `apps/web` + `apps/api` (D096, D099).

## Future clients (same backend)

| Client | When | Notes |
|---|---|---|
| Web + PWA | V1 | Only client we build now |
| Expo (Android/iOS) | After V1 | Thin client → same Express API |
| Desktop native (Tauri/Electron) | **Not planned** | Desktop users use PWA/browser (D071) |

## Principles

1. **API-first shared backend** — one Express for web, mobile, webhooks, public API  
2. **Thin clients** — quotas, conflicts, authz live on server (D072)  
3. **Reader engines can differ** — progress/annotations follow API contracts (D073)  
4. **$0-aware** — free-tier hosts, presigned uploads, outbox pattern  

## Testing & production (Phase 11)

- Pyramid tests + GitHub Actions + local runs (D074–D075)  
- Deploy: Next + Express + Postgres + object storage on free tiers (D076 / P001)  
- Simple stdout structured logs — no extra APM/Sentry required in V1 (D077)  
- No dedicated staging — local + preview deploys (D078)  

## Event / sync / webhook flows

### Upload

```
Browser → POST upload-request → Express checks auth+quota → PendingUpload
       ← presigned PUT
Browser → PUT bytes → Object storage
Browser → POST finalize → size check + extract totals → Book row (pending removed)
Cleanup job → deletes expired PendingUploads + objects (D088)
```

### Progress save

```
Reader move → memory + dirty → debounce
  → PUT progress (forward-only auto OR intentional Save)
  → state upsert + optional activity event + outbox
  → status Saved / Error
```

### Sync poll

```
Device B → GET /sync?since=N (per-user change counter, D082) → apply changes → new cursor
  book open + other device's current differs → banner "Jump there" (no auto-jump, D092)
```

### Webhook

```
Transaction: state + ActivityEvent + Outbox
Worker: SSRF check at send time → POST https endpoint (Bearer+HMAC+timestamp, no redirects) → log → retry
```

## Related docs

- DECISIONS.md, FLOWS.md, and the doc map above
