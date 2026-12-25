# Security

Phase 9 overview. Decisions D063–D068 plus earlier file/auth/webhook rules; Phase 12 refinements D080–D098.

**Final pass review:** 2026-12-08 — checklist below marked against the shipped codebase (M1–M7). Personal API keys (D098) are **deferred** and marked N/A until shipped.

## Goals

1. Users only access their own data (isolation / anti-IDOR)
2. Book files stay private (signed URLs, no public share)
3. Auth and uploads resist basic abuse (rate limits, storage limits)
4. Webhooks can’t be used to attack internal networks (SSRF guards)
5. Secrets never in git
6. Operable copyright/abuse response path

## Already decided elsewhere (keep)

| Area | Where |
|---|---|
| Private storage, no file share/dedupe/discovery | D011, Phase 3 |
| Confirmed email before a public page or webhooks | D117 |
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
- **One trusted visitor address (D119):** the web app's proxy adds a shared secret and Vercel's own visitor address; the API refuses requests without the secret and overwrites `x-client-ip` with that address. Every limiter uses it
- Sign-in bodies are limited to 32 KB; changes must come from our own origin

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

- Self-serve in Settings; requires the password or a fresh Google sign-in (five minutes), a same-origin request and the account email (D103, D106)
- Deletes storage objects first, then the User row (cascade), then all sessions
- Every new user-owned table must cascade from User — check this when adding tables
- Showcase is off by default and books are opt-in one by one (D095), so nothing becomes public without a choice  

## Secrets

- `.env` gitignored  
- No secrets in `docs/` or client bundles  
- Webhook secrets stored **encrypted** (AES-256-GCM, key in env) — we need the original to sign (D081)  
- Credentials we only verify (public API keys, D098) stored **hashed** when that feature ships; full key shown once, never logged  
- Google OAuth client secret lives only in server environment settings; no SMTP credentials are needed (D103)  

## Sign-in (D103, D106, D117)

- New accounts: Google (authorization code, verified email, no inbox access) or email and password. Terms must be accepted.
- Email accounts stay unconfirmed until Google is connected, so they can't publish a page or add webhooks. They can upload. Google users may set a password after a fresh sign-in. Hashes only; no reset emails.
- Matching emails are never merged on their own: a signed-in user must choose Connect Google.
- OAuth state/PKCE and same-origin start protect callbacks; deletion needs a fresh sign-in or the password.
- Settings lists the real sessions, and ending one works at once (D122).

## Books are untrusted files (D120)

- Checked in a separate worker thread, one at a time, with limits on size, unpacked size, entries and time.
- In the reader, book pages can't run scripts, load outside files or lead anywhere except book pages and safe web links.

## Browser rules (`apps/web/security-headers.ts`)

- A Content-Security-Policy limits scripts, files, frames and form targets to our own site and the storage host. HTTPS is enforced on the live site.
- **Trade-off:** inline scripts are allowed, because prerendered pages can't carry a per-request code. Book pages have their own policy that allows none.

## If something goes wrong (runbook)

The API writes one JSON line per security event. In Render → Logs, search `"security"`:

| Search | Means | Do |
|---|---|---|
| `auth_failed` | Failed sign-ins (4xx) | Many from one network: someone is guessing. Limits already slow them down |
| `rate_limited` | A sign-in limit was hit | Same as above |
| `proxy_rejected` | Someone called the API directly | Harmless alone. If the site itself fails, the two `PROXY_SHARED_SECRET` values differ |
| `origin_rejected` | A change came from another site | Check `WEB_ORIGIN` if real users are affected |
| `session_revoked` | A reader signed out another browser | Nothing |

- **One account is taken over:** `npm run admin:disable-user -w api` signs it out everywhere. Re-enable after talking to the owner.
- **A secret leaked:** change it at its provider first, then in Render/Vercel, then redeploy. A new `BETTER_AUTH_SECRET` signs everyone out. A new `PROXY_SHARED_SECRET` must be set on both hosts. A new `WEBHOOK_ENCRYPTION_KEY` makes saved webhook secrets unreadable.
- **Personal data may have been seen:** write down what, when and who; stop the cause; then tell the people affected and check your legal duty to report it. Get professional advice.
- **Copyright complaint:** `npm run admin:remove-book -w api`. It says when the file is really gone, and when an owner reaches 3 complaints.

## Checklist for implementers (reviewed 2026-12-08)

- [x] Every book/annotation query scoped by `userId`  
- [x] Presigned URLs short-lived; ownership checked before issue  
- [x] Rate limits on auth + upload + webhook test (+ public showcase GET)  
- [x] Buttons disable in-flight; idempotency on mutates  
- [x] Webhook URL validation (https, no private IPs — checked at send time, no redirects)  
- [x] Webhook secrets encrypted at rest, encryption key only in env  
- [x] No reset or verification-email endpoints yet (D117)  
- [x] Abandoned uploads cleaned up; oversized objects deleted at finalize (D088)  
- [x] Delivery timeouts  
- [x] Report/takedown path documented (`/report`, [LEGAL.md](LEGAL.md), SECURITY) — set `NEXT_PUBLIC_ABUSE_EMAIL` when you go public  

- [x] Disabled accounts can't sign in; disabling deletes all sessions (D097)  
- [x] Account deletion needs fresh Google authentication + explicit confirmation and removes storage objects + all user rows (D094/D103)  
- [x] Moderation scripts write a `ModerationAction` record and are never run by agents against production (D097)  
- [~] API keys (D098) — **deferred**; N/A until shipped  
- [x] Public showcase exposes no storage keys / files / highlight quotes (D095 / D006)  
- [ ] **Deploy-time:** same `PROXY_SHARED_SECRET` on Vercel and Render (D119)  

## Open before / at deploy

| Item | Notes |
|---|---|
| Abuse inbox | `NEXT_PUBLIC_ABUSE_EMAIL` on `/report` |
| `PROXY_SHARED_SECRET` on both hosts | D119 |
| Google OAuth credentials + callback | D103; live Google round trip pending |
| Hosting vendors | P001 |
| Counsel (optional) | P007 waived for launch; revisit only if you want |
