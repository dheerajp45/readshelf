# Events

Reading activity event types for V1. Payloads are sketched; exact JSON fields freeze when we implement APIs.

**Rules (D043–D046):**
- Current **state** tables remain source of “now”
- Important actions also append an **activity event**
- Mutating APIs require **idempotency keys**
- Event `id` = UUID; `createdAt` = **server** time

## Event types (V1)

| Event type | When |
|---|---|
| `progress.updated` | Meaningful progress save (Save button / offline log; auto-saves emit nothing), not every page tick |
| `highlight.created` | New highlight |
| `highlight.updated` | Highlight color changed (D027). Text snapshot is fixed at creation (D018); a note linked to a highlight is a separate Note (D038) and emits `note.*` events |
| `highlight.deleted` | Highlight removed |
| `bookmark.created` | Bookmark added |
| `bookmark.updated` | Bookmark label changed (D093) |
| `bookmark.deleted` | Bookmark removed |
| `note.created` | Free-standing or linked note created |
| `note.updated` | Note text changed |
| `note.deleted` | Note removed |
| `offline_log.created` | Manual offline reading log saved (always — even when the log did not move `currentPosition`, D091) |
| `session.started` | Reader opened / session begins |
| `session.ended` | Reader left, or no check-in for 150 seconds |

## Common envelope (sketch)

```json
{
  "id": "uuid",
  "type": "highlight.created",
  "userId": "uuid",
  "bookId": "uuid",
  "createdAt": "2026-11-25T04:10:00.000Z",
  "idempotencyKey": "client-key",
  "payload": {}
}
```

Personal API keys (D098) are deferred post-V1. When/if keys ship, writes through a key emit the same events as the web app and record `apiKeyId` where a device would be recorded.

## Not in V1 event product

- Per-page-tick progress events
- Full analytics events (WPM, heatmap cells, leaderboard) — wishlist after simple sessions work

## Webhooks

Phase 8 will deliver a subset of these types to subscribed endpoints (outbox). Persistence of activity succeeds even if delivery is queued separately.
