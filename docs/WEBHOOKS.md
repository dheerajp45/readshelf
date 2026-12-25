# Webhooks

Beginner-friendly spec. Decisions: D057–D062, D118. On by default; `WEBHOOKS_ENABLED=false` on the API switches them off. Production needs `WEBHOOK_ENCRYPTION_KEY`.

## What it is

We **push** JSON to a URL the user owns when a reading activity happens.  
Their personal app / helper receives it. Our UI still uses normal REST.

**Save first, notify later:** activity persistence must succeed even if their URL is down (outbox).

## User setup (Integrations)

1. Add endpoint URL (`https://…` only)
2. Choose event types to subscribe (from EVENTS.md)
3. We show a **secret** once (bearer + HMAC key material as we define at implement); we store it **encrypted**, never hashed, because we need it to sign every delivery (D081)
4. Optional: change the secret. For 24 hours each delivery is signed with both

## Security checklist

| Layer | Purpose |
|---|---|
| HTTPS only | Encrypted transport |
| Bearer token | Shared password in header |
| HMAC-SHA256 | Body fingerprint with secret |
| Timestamp | Reject old replayed requests |
| Event `id` | Their app can ignore duplicates on our retries |
| SSRF guard (D066, D090) | Port 443 only. The host is looked up once at **send time**, every address must be public, and we connect only to those; redirects not followed |
| Delivery timeout (D066) | Don’t hang workers on slow URLs |
| Max endpoints / user (D066) | Free-tier abuse control |
| Send test (D066) | Debug from Integrations UI |

**Header names + skew (P017 locked at implement):**
- `Authorization: Bearer <secret>`
- `X-Readshelf-Timestamp` — Unix seconds; receivers should reject if skew &gt; **5 minutes**
- `X-Readshelf-Signature` — `sha256=` + HMAC-SHA256 hex of `` `${timestamp}.${rawBody}` ``
- `X-Readshelf-Signature-Previous` — same format, made with the old secret, only for 24 hours after a change
- `X-Readshelf-Delivery-Id` / `X-Readshelf-Event-Id`
- Limits (P018): max **5** endpoints/user, **10** delivery attempts over about 24 hours, **8s** timeout, test-send **10 / 15 min**

## Delivery flow

```
1. User action → save state + activity event + outbox row (one transaction)
2. Respond to user quickly
3. Worker reads outbox → POST to endpoint with auth headers
4. Success → mark delivered; log attempt
5. Failure → retry with exponential backoff; log attempt
6. Max attempts → mark failed; user can see in delivery history
7. 10 failures in a row over a day → the address is switched off and shows why
```

**Where the worker runs (D089):** inside the Express process in V1. Free hosts that sleep when idle pause the worker too — deliveries wait until the server wakes, but nothing is lost because the outbox keeps every pending delivery. Final vendor = P016 at deploy.

## Retries

- Exponential backoff
- Max attempts capped
- Delivery log kept for debugging

## Not webhooks

- Paper **Log reading** (user enters progress) — different feature; may *emit* an event that webhooks can subscribe to
- Our own Next.js UI fetching books — that’s REST API
