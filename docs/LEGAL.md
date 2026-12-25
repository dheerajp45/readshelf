# Legal pages

Product terms live in the app. **No separate lawyer stage** for this launch (human 2026-12-08) — these pages are the published rules.

| Path | Purpose |
|---|---|
| `/terms` | Private library, upload rights, quotas, showcase, webhooks, takedown, account deletion |
| `/privacy` | What we store, sessions, public showcase surface, deletion |
| `/report` | Copyright/abuse contact + process; email from `NEXT_PUBLIC_ABUSE_EMAIL` when set |

## Launch checklist (owner)

- [ ] Set `NEXT_PUBLIC_ABUSE_EMAIL` so `/report` shows a real inbox
- [ ] Skim `/terms` and `/privacy` once before going public
- [ ] Keep owner scripts ready: `admin:remove-book`, `admin:disable-user` (D097)

## Note on P007

P007 in DECISIONS originally meant “counsel-reviewed copy.” For this project launch we **ship the product pages as-is**. Revisit counsel later only if you want to.

## Operable controls (already built)

- Upload acknowledgement + DRM rejection
- Owner moderation scripts + `ModerationAction`
- Self-serve account deletion after a password or fresh Google sign-in, plus typing the email (D094/D106)
- Showcase off by default; files never on the public page
