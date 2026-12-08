# Skills & UI stack

What you (and AI agents) should know or learn for this project.  
UI libraries below are **intended V1 front-end toolkit** unless DECISIONS override later.

---

## How learning works now (updated)

- Agents may generate **fuller milestone code** (not only 2–3 functions at a time).
- You learn by **reading the code afterward** + asking questions.
- Agents must still **explain** architecture, file roles, and data flow after each milestone — not dump and disappear.
- Product/architecture decisions stay in `docs/`; don’t invent new scope while coding.

---

## UI / frontend skills

| Skill | Why |
|---|---|
| **HTML/CSS/JS fundamentals** | Everything builds on this |
| **TypeScript** | Typed React/Next and shared types |
| **React** | Components, state, effects, forms |
| **Next.js App Router** | Routes, layouts, SSR where useful |
| **Tailwind CSS** | Utility styling (base for shadcn) |
| **shadcn/ui** | Accessible building-block components (Button, Dialog, Form, Sheet, Dropdown…) on top of Radix + Tailwind |
| **Aceternity UI** | Higher-polish marketing/motion patterns (hero, cards, effects) — use selectively; don’t fight reader UX with noise |
| **Responsive layout** | Mobile-first library + reader chrome + FAB |
| **Client data fetching** | Cookies/credentials to Express; loading/error states |
| **PDF.js + epub.js** | Actual book rendering |
| **PWA basics** | Manifest, installability (not full offline books in V1) |
| **a11y basics** | Labels, focus, contrast, keyboard |

### UI library usage guidance

1. **shadcn/ui** = default for app chrome (library, settings, forms, dialogs, sheets for TOC/annotations).  
2. **Aceternity UI** = optional polish on landing/marketing/showcase surfaces — not inside the dense reader if it hurts reading.  
3. Respect product design constraints in chat/rules (avoid generic “AI slop” purple/glow overload; reader stays calm).  
4. Prefer composing shadcn primitives over one-off CSS when possible.

---

## Backend skills

| Skill | Why |
|---|---|
| **Node.js + Express** | Our API server |
| **REST + JSON** | API design, status codes, error shape |
| **PostgreSQL** | Relational data |
| **Prisma** | Schema, migrations, queries |
| **Better Auth** | Google OAuth, sessions, verified identities, safe account linking |
| **Cookies + Next.js rewrites (proxy)** | Next ↔ Express auth with first-party cookies (D080) |
| **OAuth / OpenID Connect** | Google identity scopes, callback URLs, state/PKCE, recent authentication (D103) |
| **Encryption at rest (AES-GCM)** | Webhook secrets we must reuse (D081) |
| **Presigned S3 uploads** | Large files on $0 hosts |
| **File validation** | Magic bytes, quotas, encrypted-file reject |
| **Idempotency** | Safe retries |
| **API key auth (bearer)** | Personal keys: generate, hash, look up, levels, revoke (D098) |
| **Outbox + background worker** | Webhooks without blocking saves |
| **HMAC-SHA256 + bearer + timestamp** | Webhook authenticity |
| **Sync cursor / LWW / high-water progress** | Multi-device rules (change counter cursor, D082) |
| **Background jobs** | Outbox delivery + pending-upload cleanup inside Express (D088, D089) |

---

## Security skills

| Skill | Why |
|---|---|
| **Auth vs authorization** | Who you are vs what you may touch |
| **User isolation / anti-IDOR** | Always scope by `userId` |
| **Secrets in env** | Never commit keys |
| **Rate limiting** | Abuse control |
| **SSRF awareness** | Safe webhook URLs — check at send time, no redirects (D090) |
| **Input validation** | Don’t trust the client |
| **XSS/CSRF basics** | Web session safety |
| **Copyright/takedown ops** | Private library posture; owner scripts + moderation records (D097) |
| **Account deletion / data lifecycle** | Re-auth, cascade deletes, storage cleanup (D094) |

---

## Testing / DevOps skills

| Skill | Why |
|---|---|
| **npm workspaces** | Two apps in one repo (D096) |
| **Neon + `.env` secrets** | Cloud dev database via connection strings kept out of git (D099) |
| **Unit + integration tests** | Pyramid (D074) — Vitest (D096) |
| **E2E tests** | A few smoke flows — Playwright (D096) |
| **ESLint + Prettier** | Consistent, cleaner code (D096) |
| **GitHub Actions CI** | Auto-test on push |
| **Deploy split** | Vercel-like + Express host + DB + object storage |
| **Structured logging** | Simple stdout (no extra APM required V1) |

---

## Soft / process skills

| Skill | Why |
|---|---|
| Read `docs/` before coding | Agent handoff |
| Explain file responsibilities | Learning goal |
| Ask when unclear | No assumptions |
| Tradeoffs ($0, scope, security) | Senior judgment |

---

## Suggested learning order (practical)

1. TypeScript + React + Next basics  
2. Tailwind + **shadcn/ui** setup  
3. Express + Prisma + Postgres  
4. Better Auth cookies through the Next.js `/api` proxy  
5. Presigned upload flow  
6. PDF.js / epub.js reader shell  
7. Sync + idempotency  
8. Webhooks HMAC/outbox  
9. Light **Aceternity** on marketing pages only  
10. CI + free-tier deploy  

---

## For AI agents

Treat this file as the **skills checklist**. Prefer shadcn for app UI; Aceternity only where motion/marketing helps. Follow DECISIONS.md over trendy UI demos.
