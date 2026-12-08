# Security

Phase 9 overview. Decisions D063–D068 plus earlier file/auth/webhook rules; Phase 12 refinements D080–D098.

**Final pass review:** 2026-12-08 — checklist below marked against the shipped codebase (M1–M7). Personal API keys (D098) are **deferred** and marked N/A until shipped.

## Goals

1. Users only access their own data (isolation / anti-IDOR)
2. Book files stay private (signed URLs, no public share)
3. Auth and uploads resist basic abuse (rate limits, soft verify)
4. Webhooks can’t be used to attack internal networks (SSRF guards)
5. Secrets never in git
6. Operable copyright/abuse response path

## Already decided elsewhere (keep)

| Area | Where |
|---|---|
| Private storage, no file share/dedupe/discovery | D011, Phase 3 |
| Soft email verify before upload | D041 |
| Better Auth + HTTP-only cookies | D039, D042 |
| UUID ids | D037 |
| Idempotency on mutating APIs | D045 |
| Webhook HTTPS + HMAC + bearer + timestamp + outbox | D057–D062 |
| Quotas | D031 |
| Encrypted PDF/EPUB blocked | D035 |
| Showcase opt-in; no public files/highlights in V1 | D095, D006 |

## Rate limiting (D064)

Limit sensitive routes: login, upload/presign, mutations, webhook tests, public API. Numbers = P018.

- Each limit ships **with the milestone that creates the risk**, not in a final pass (D090)
- Express sits behind the Next.js `/api` proxy, so it must trust the proxy and read the client IP from `X-Forwarded-For` (D080)
- **Client IP must not be spoofable** (found 2026-11-25): Next.js rewrites pass a client's own `X-Forwarded-For` through and don't add one. So `apps/web/src/proxy.ts` strips it on `/api` (kept on Vercel, whose edge sets it), Express resolves one IP via `TRUST_PROXY` and hands it to Better Auth as `x-client-ip` (overwriting any client value). Both rate limiters key on that same IP
- **Before deploy:** set `TRUST_PROXY` to the real proxy hop count, and stop callers from reaching Express directly with a fake header (shared secret header from Next → Express, or private networking)

## Double-submit (D065)

| Layer | Behaviour |
|---|---|
| **UI** | Disable button / loading state after one click until request completes |
| **Backend** | Idempotency keys + rate limits; never trust UI-only |

## Webhook hardenings (D066)

- HTTPS only  
- Block private/localhost targets (SSRF) — check the resolved IP at **send time**, not only when saved; **don’t follow redirects** (D090)  
- Per-attempt timeout  
- Max endpoints per user  
- Send test event in UI  

## Public API auth (D067 → D098) — deferred post-V1

Design kept in DECISIONS; **not shipped**. When added: hashed keys, bearer header, scopes, session-only Integrations, etc.

## Copyright / abuse process (D068) — outline

Exact legal wording = P007. Required operable steps:

1. **Upload acknowledgement** — user confirms they have rights to store the file  
2. **Report contact** — `/report` + `NEXT_PUBLIC_ABUSE_EMAIL` when set (see [LEGAL.md](LEGAL.md))  
3. **Takedown** — verify complaint → remove content promptly → notify user when appropriate  
4. **Repeat infringer** — disable accounts after repeated valid complaints  
5. **No redistribution features** — keep product as private library, not a file host for sharing  

**How it's operated (D097):** owner-only scripts (`admin:remove-book`, `admin:disable-user`); each writes a `ModerationAction` record; disable = `disabledAt` set + all sessions deleted + login refused. Only the human runs these against production — never agents. Admin pages later only if volume grows.

## Account deletion (D094)

- Self-serve in Settings; requires fresh Google sign-in (five-minute session window), same-origin request and account-email confirmation (D103)
- Deletes storage objects first, then the User row (cascade), then all sessions
- Every new user-owned table must cascade from User — check this when adding tables
- Showcase is off by default and books are opt-in one by one (D095), so nothing becomes public without a choice  

## Secrets

- `.env` gitignored  
- No secrets in `docs/` or client bundles  
- Webhook secrets stored **encrypted** (AES-256-GCM, key in env) — we need the original to sign (D081)  
- Credentials we only verify (public API keys, D098) stored **hashed** when that feature ships; full key shown once, never logged  
- Google OAuth client secret lives only in server environment settings; no SMTP credentials are needed (D103)  

## Google-only authentication (D103)

- Only Google authorization-code sign-in with identity/email/profile scopes; no inbox access.
- Explicit signup and terms acceptance; returning sign-in cannot silently create users.
- Provider email must be verified. Implicit account linking also requires the existing local email to be verified.
- OAuth state/PKCE and same-origin initiation protect callbacks; deletion reauthentication is bound to the original user.
- Password/reset/verification-email and direct public delete endpoints are disabled. No auth emails or SMTP.
- Google credentials and callback URLs must be configured; see [DEPLOYMENT.md](DEPLOYMENT.md).

## Checklist for implementers (reviewed 2026-12-08)

- [x] Every book/annotation query scoped by `userId`  
- [x] Presigned URLs short-lived; ownership checked before issue  
- [x] Rate limits on auth + upload + webhook test (+ public showcase GET)  
- [x] Buttons disable in-flight; idempotency on mutates  
- [x] Webhook URL validation (https, no private IPs — checked at send time, no redirects)  
- [x] Webhook secrets encrypted at rest, encryption key only in env  
- [x] No password or verification-email endpoints (Google-only, D103)  
- [x] Abandoned uploads cleaned up; oversized objects deleted at finalize (D088)  
- [x] Delivery timeouts  
- [x] Report/takedown path documented (`/report`, [LEGAL.md](LEGAL.md), SECURITY) — set `NEXT_PUBLIC_ABUSE_EMAIL` when you go public  

- [x] Disabled accounts can't sign in; disabling deletes all sessions (D097)  
- [x] Account deletion needs fresh Google authentication + explicit confirmation and removes storage objects + all user rows (D094/D103)  
- [x] Moderation scripts write a `ModerationAction` record and are never run by agents against production (D097)  
- [~] API keys (D098) — **deferred**; N/A until shipped  
- [x] Public showcase exposes no storage keys / files / highlight quotes (D095 / D006)  
- [ ] **Deploy-time:** `TRUST_PROXY` hop count + block direct Express abuse of `X-Forwarded-For` (see Rate limiting)  

## Open before / at deploy

| Item | Notes |
|---|---|
| Abuse inbox | `NEXT_PUBLIC_ABUSE_EMAIL` on `/report` |
| TRUST_PROXY + API exposure | D080 / D064 |
| Google OAuth credentials + callback | D103; live Google round trip pending |
| Hosting vendors | P001 |
| Counsel (optional) | P007 waived for launch; revisit only if you want |
