# R5 tokens (Doop canvas -HkEGUxP55)

Source: `get_tokens` name pattern `*r5*`. Use as `var(--name)`. Dark column only where the value differs; blank = same as light. Values are in the Doop design; the app should map them to its own theme (Tailwind v4 / CSS variables) using these exact values.

## Colour: surfaces and text

| Token | Light | Dark | Purpose |
|---|---|---|---|
| `--color-r5-bg` | #F6F6F3 | #0B0B0D | App ground (paper) behind panels |
| `--color-r5-surface` | #FFFFFF | #141417 | Cards, main panel, dialogs, inputs |
| `--color-r5-raised` | #FFFFFF | #202026 | Floating: menus, popovers, mobile dock, toasts |
| `--color-r5-muted` | #EEEEEA | #1C1C20 | Hover fills, progress track, segmented track, skeletons |
| `--color-r5-border` | #E4E4DF | #2A2A30 | Hairlines, control borders |
| `--color-r5-border-strong` | #CFCFC8 | #3A3A42 | Input borders, raised edges in dark |
| `--color-r5-fg` | #17171A | #F3F3F5 | Primary text |
| `--color-r5-fg-muted` | #696970 | #A3A3AD | Secondary text, captions, idle icons (4.5:1+) |
| `--color-r5-fg-subtle` | #8E8E95 | #76767F | Placeholders and disabled text only |

## Colour: accent and status

| Token | Light | Dark | Purpose |
|---|---|---|---|
| `--color-r5-accent` | #3451D1 | #8FA3FF | The one accent: primary action, active nav, progress, focus, bookmark ribbon |
| `--color-r5-accent-hover` | #2A43B5 | #A9B9FF | Hover of accent |
| `--color-r5-on-accent` | #FFFFFF | #0B0B0D | Text on accent |
| `--color-r5-accent-soft` | #ECEFFC | #1E2340 | Selected rows, active chips, avatar fill |
| `--color-r5-accent-ink` | #2A40A6 | #C3CDFF | Text on accent-soft |
| `--color-r5-success` | #1D7A4E | #6BD19C | Finished, Saved |
| `--color-r5-success-soft` | #E6F3EB | #16291F | Success badge fill |
| `--color-r5-warning` | #9A5B00 | #F2B35B | Pending save, quota nearly full, unverified email |
| `--color-r5-warning-soft` | #FBF0DC | #2E2211 | Warning banner/badge fill |
| `--color-r5-danger` | #C0362C | #FF8A80 | Destructive actions, errors |
| `--color-r5-danger-soft` | #FBE9E7 | #33171A | Danger badge fill |
| `--color-r5-on-danger` | #FFFFFF | #0B0B0D | Text on danger buttons |
| `--color-r5-scrim` | rgba(23,23,26,.42) | rgba(0,0,0,.62) | Dialog and sheet backdrop |
| `--color-r5-focus` | rgba(52,81,209,.35) | rgba(143,163,255,.45) | 3px focus ring |

## Colour: highlights, dots, reader pages

| Token | Light | Dark | Purpose |
|---|---|---|---|
| `--color-r5-hl-yellow` | rgba(255,214,84,.42) | rgba(255,214,84,.30) | Highlight fill (product colour id yellow) |
| `--color-r5-hl-green` | rgba(134,222,172,.42) | rgba(134,222,172,.28) | Highlight green |
| `--color-r5-hl-blue` | rgba(147,197,253,.42) | rgba(147,197,253,.28) | Highlight blue |
| `--color-r5-hl-pink` | rgba(249,168,212,.40) | rgba(249,168,212,.28) | Highlight pink |
| `--color-r5-dot-yellow` | #D99A1F | | Colour swatch dot |
| `--color-r5-dot-green` | #2F9E6A | | Colour swatch dot |
| `--color-r5-dot-blue` | #3B82F6 | | Colour swatch dot |
| `--color-r5-dot-pink` | #E05589 | | Colour swatch dot |
| `--color-r5-page-paper` | #FFFFFF | | Reader "Paper" page background |
| `--color-r5-page-paper-ink` | #1C1C1E | | Reader "Paper" text |
| `--color-r5-page-sepia` | #F5ECD9 | | Reader "Sepia" page background |
| `--color-r5-page-sepia-ink` | #3B2F22 | | Reader "Sepia" text |
| `--color-r5-page-night` | #16161A | | Reader "Night" page background |
| `--color-r5-page-night-ink` | #D9D9DE | | Reader "Night" text |

## Colour: navigation and covers

| Token | Light | Dark | Purpose |
|---|---|---|---|
| `--color-r5-nav-bg` | #17171A | #25252C | Desktop pill nav and mobile dock track |
| `--color-r5-nav-edge` | rgba(0,0,0,0) | #3F3F48 | Pill edge |
| `--color-r5-nav-ink` | #B9B9C1 | #C9C9D1 | Idle nav labels on the pill |
| `--color-r5-nav-active` | #FFFFFF | #F3F3F5 | Active pill item fill |
| `--color-r5-nav-active-ink` | #17171A | #0B0B0D | Active pill item text |
| `--color-r5-cover-blank` | #E8E5DD | #24242A | Typographic fallback cover (most PDFs) |
| `--color-r5-cover-blank-ink` | #2B2B30 | #E4E4E9 | Typographic cover text |

## Radius

| Token | Value | Use |
|---|---|---|
| `--radius-r5-sm` | 6px | Small inner elements |
| `--radius-r5-md` | 8px | Buttons, inputs |
| `--radius-r5-lg` | 12px | Cards, main panel |
| `--radius-r5-xl` | 16px | Dialogs, sheets |
| `--radius-r5-pill` | 999px | Nav pill, dock, chips, badges |

## Spacing

Only these steps exist as tokens: `--spacing-r5-1` 4px, `--spacing-r5-2` 8px, `--spacing-r5-3` 12px, `--spacing-r5-4` 16px, `--spacing-r5-6` 24px, `--spacing-r5-8` 32px, `--spacing-r5-10` 40px, `--spacing-r5-16` 64px.

Layout rules (from guideline): tight inside groups 4 to 12px, generous between groups 32 to 48px. Desktop main panel padding 32px top, 40px sides, 48px bottom. Mobile side padding 16px.

## Typography

**Families**

| Token | Stack | Use |
|---|---|---|
| `--font-r5-sans` | "Geist", ui-sans-serif, system-ui, sans-serif | All UI text |
| `--font-r5-serif` | "Literata", Georgia, serif | Book text in readers; landing headline italic span; auth left page. Never for controls |
| `--font-r5-mono` | "Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace | Page numbers, running heads, keyboard hints, webhook secrets |

**Loading (Google Fonts, from every frame head)**

`https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500&family=Literata:ital,opsz,wght@0,7..72,400;0,7..72,500;1,7..72,400&display=swap`

App: load the same families (Geist 400/500/600, Geist Mono 400/500, Literata roman 400/500 and italic 400, opsz 7 to 72), e.g. via `next/font/google` in apps/web. Weights used: 400, 500, 600 only.

**Size scale**

| Token | Size | Use |
|---|---|---|
| `--text-r5-xs` | 12px | Mono running heads, page numbers, tiny meta |
| `--text-r5-sm` | 13px | Captions, helper and hint text |
| `--text-r5-base` | 14px | Default desktop UI text |
| `--text-r5-md` | 16px | Default mobile UI text, card titles |
| `--text-r5-lg` | 20px | Section headings |
| `--text-r5-xl` | 28px | Page titles (weight 600, letter-spacing -0.025em) |
| `--text-r5-2xl` | 40px | Display (weight 600, letter-spacing -0.03em, line-height 1.1) |
| `--text-r5-3xl` | 60px | Landing hero only |

Reader body text: Literata 19px / line-height 1.7 default, adjustable in Display.

No line-height, letter-spacing, font-weight or shadow tokens exist in Doop. Use the values stated in the guideline and component specs.

## Shadows, motion, breakpoints

- **Shadows:** no shadow tokens defined. Raised layers (menus, toasts, dialogs, dock) use a soft shadow; the design uses hairlines before boxes, so keep shadows minimal. Pick one shared `--shadow-r5-raised` in the app.
- **Motion:** no motion tokens defined. Guideline: static skeletons are acceptable (reduced motion); respect `prefers-reduced-motion`.
- **Breakpoints:** none tokenised. Frames are drawn at 390px (mobile) and 1280px (desktop). Desktop shell (top bar, pill nav) above that width, mobile tab shell (dock, mobile bars) below. See shell.md.
- **Container:** none tokenised. Desktop content max about 1120px inside the main panel.

## Notes for implementers

- The app must mirror these values on `:root` and `.dark` (or `[data-theme=dark]`) using the same names.
- Icon/size sizes: icons 16px, 1.75 stroke.
