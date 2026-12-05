# Webhooks

Beginner-friendly spec. Decisions: D057–D062.

## What it is

We **push** JSON to a URL the user owns when a reading activity happens.  
Their personal app / helper receives it. Our UI still uses normal REST.

**Save first, notify later:** activity persistence must succeed even if their URL is down (outbox).

## User setup (Integrations)

1. Add endpoint URL (`https://…` only)
2. Choose event types to subscribe (from EVENTS.md)
3. We show a **secret** once (bearer + HMAC key material as we define at implement); we store it **encrypted**, never hashed, because we need it to sign every delivery (D081)
4. Optional: rotate secret (dual-secret window)

## Security checklist

| Layer | Purpose |
|---|---|
| HTTPS only | Encrypted transport |
| Bearer token | Shared password in header |
| HMAC-SHA256 | Body fingerprint with secret |
| Timestamp | Reject old replayed requests |
| Event `id` | Their app can ignore duplicates on our retries |
| SSRF guard (D066, D090) | Reject localhost / private IP targets — resolved IP checked at **send time**; redirects not followed |
| Delivery timeout (D066) | Don’t hang workers on slow URLs |
| Max endpoints / user (D066) | Free-tier abuse control |
| Send test (D066) | Debug from Integrations UI |

**Header names + skew (P017 locked at implement):**
- `Authorization: Bearer <secret>`
- `X-Readshelf-Timestamp` — Unix seconds; receivers should reject if skew &gt; **5 minutes**
- `X-Readshelf-Signature` — `sha256=` + HMAC-SHA256 hex of `` `${timestamp}.${rawBody}` ``
- `X-Readshelf-Delivery-Id` / `X-Readshelf-Event-Id`
- Limits (P018): max **5** endpoints/user, **8** delivery attempts, **8s** timeout, test-send **10 / 15 min**

## Delivery flow

```
1. User action → save state + activity event + outbox row (one transaction)
2. Respond to user quickly
3. Worker reads outbox → POST to endpoint with auth headers
4. Success → mark delivered; log attempt
5. Failure → retry with exponential backoff; log attempt
6. Max attempts → mark failed; user can see in delivery history
```

**Where the worker runs (D089):** inside the Express process in V1. Free hosts that sleep when idle pause the worker too — deliveries wait until the server wakes, but nothing is lost because the outbox keeps every pending delivery. Final vendor = P016 at deploy.

## Retries

- Exponential backoff
- Max attempts capped
- Delivery log kept for debugging

## Not webhooks

- Paper **Log reading** (user enters progress) — different feature; may *emit* an event that webhooks can subscribe to
- Our own Next.js UI fetching books — that’s REST API
