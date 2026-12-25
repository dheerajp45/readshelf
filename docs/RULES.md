# Rules

Mandatory for every human and AI agent working on this project.

## 1. Methodology (every phase / major component)

1. **Discuss** — objective, requirements, behaviour, problems  
2. **Understand concepts** — teach terminology before locking decisions  
3. **Explore alternatives** — more than one approach when it matters  
4. **Make decisions** — explicit human approval for product/architecture  
5. **Document** — update `docs/` (DECISIONS.md, PROGRESS.md, …)  
6. **Implement** — only after approval; follow documented design  
7. **Review** — explain what was built, edge cases, tests; human learns by reading code  

Do not skip undecided phases. Do not implement systems that contradict DECISIONS.

## 2. No assumptions

- If anything is unclear — even small — **ask the human**  
- Do not invent product requirements  
- Do not change finalized architecture without discussion  
- Docs win over chat memory once written  

## 3. Coding step size (UPDATED)

- **Milestone-sized / fuller code is allowed** — not limited to 2–3 functions per turn  
- Prefer completing a **coherent milestone slice** (e.g. health+scaffold, auth module, upload flow) with readable structure  
- Still **do not** silently build the entire unfinished product in one shot when the human only asked for one milestone  
- After generating code: **explain** folders, main modules, and data flow so the human can study and ask questions  
- Human’s learning mode: **read the code slowly afterward**; agent supports with explanations  

## 4. Code readability

- Clear, full-word names (`getUserBooks`, not `getUB`)  
- Focused modules; avoid clever noise  
- **Comments:** short, only when intent isn’t obvious — no long AI essay comments  
- TypeScript should help reading  

## 5. Teaching and senior-architect role

- Name techniques (presigned URL, idempotency, outbox, …) when used  
- Challenge weak decisions; wait for approval before changing locks  
- Human should eventually explain file roles and flows to a senior eng  
- Built-ins can be dense; architecture must stay explainable  

## 6. Dependencies and features

- New dependency: explain why; agree when it’s a real choice  
- UI kit direction: **shadcn/ui** + Tailwind; **Aceternity UI** for selective marketing polish — see SKILLS.md  
- No unapproved product features  
- Keep maintainable and typed  

## 7. Quality bar

- Loading, errors, edge cases, security for what you ship  
- Appropriate tests (pyramid)  
- Don’t call it done if unexplained and unchecked  

## 8. Documentation

- `docs/` committed for agent handoff  
- No secrets in docs/git  
- Maintain as relevant (including **SKILLS.md**)  

## 9. Agent startup protocol

1. RULES.md  
2. PROJECT_OVERVIEW.md  
3. DECISIONS.md  
4. SKILLS.md (UI/backend skill expectations)  
5. ROADMAP.md + PROGRESS.md  
6. IMPLEMENTATION.md when coding  
7. Do **Next exact step** only  
8. Ask before assuming  

## 10. Product constraints

- $0 / free-tier aware  
- Copyright-safe private library  
- Confirmed email before a public page (D117)  
- Deep app-offline deferred; paper log ≠ app offline  
- Desktop = PWA only; Expo mobile later  

## 11. Git

- No secrets  
- Commit only when human asks  
