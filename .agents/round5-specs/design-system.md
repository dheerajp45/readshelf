# R5 design system (rules and components)

Source: guideline `r5-design-system`, component list and `get_component` reads (R5Button, R5Book, R5AuthBook, R5TopBar). Tokens in tokens.md.

Confidence: exact for R5Button, R5Book, R5AuthBook, R5TopBar (CSS read). For the other components the anatomy, sizes and states come from the component descriptions and the guideline; fills and tints for Chip, Badge, Menu and Toast are inferred from those descriptions. Check the component in Doop (`get_component`) before building a component not listed as exact.

## Rules

- **Calm around the covers.** Paper and ink neutrals. ONE accent (ink blue `--color-r5-accent`) for: main action, active nav, progress, links, focus ring, bookmark ribbon. Highlights use the four highlight colours, never the accent.
- Fonts: Geist for all interface text. Literata only for book text and rare editorial moments (landing headline italic, auth left page). Geist Mono for page numbers, running heads, keyboard hints, webhook secrets.
- Sentence case everywhere. Weights 400, 500, 600 only.
- Type: page title 28/600; card title 16/600; body 14 desktop (16 mobile); captions 13 muted; mono 12 for page numbers ("P. 194 / 880").
- Spacing: tight inside groups (4 to 12px), generous between groups (32 to 48px). Prefer whitespace and hairlines over card boxes. No decorative gradients, no glassmorphism, no meaningless metrics.
- Contrast: text at least 4.5:1. `fg-muted` is the lightest text allowed for information. `fg-subtle` is placeholders and disabled only. Never use muted text for actions.
- Focus ring: `0 0 0 3px var(--color-r5-focus)`.
- Touch targets at least 44px on mobile (use `lg` sizes).
- Icons: lucide-style line icons, 16px, stroke 1.75, currentColor. Never emoji or unicode symbols as icons.
- One primary (ink-blue) button per view. Destructive confirms are red and come after Cancel.
- Buttons and dialogs: secondary/outline first, primary or danger last (right-aligned footer).
- Dark theme: same structure, tokens switch. Dark frames use the dark token column; the dark desktop top bar uses the sun icon for the theme toggle.
- Page title pattern and mobile shells: see shell.md.
- Reduced motion: skeletons are static; no decorative motion required.

## Components

Sizes and anatomy below. Each one is built from tokens only.

### Button (R5Button)
- Variants: `primary` (accent fill, on-accent text; hover accent-hover), `secondary` (muted fill, fg text), `outline` (surface fill, border-strong 1px, fg text, faint shadow), `ghost` (transparent, fg-muted text), `danger` (danger fill, on-danger text).
- Sizes: `sm` 32px tall, 12px side padding, 13px text; `md` 36px, 14px padding, 14px text (default); `lg` 44px, 18px padding, 15px text. Use `lg` for mobile primary actions.
- Width: `auto` or `full` (100%).
- Shape: 8px radius, Geist 500, gap 8px for icon. Optional leading R5Icon in the icon slot (hidden when empty).
- States: default; hover (primary goes to accent-hover; other variants have no hover rule in the component CSS); `disabled` (muted fill, border, fg-muted text, no shadow, default cursor); `loading` (opacity .75, progress cursor). Focus: focus ring.
- Copy examples in frames: "Upload book", "Log reading", "Last read", "Cancel", "Delete book", "Resume", "Start your shelf", "Saving…" (disabled), "Jump there", "Try again", "Open".

### IconButton (R5IconButton)
- Variants: `ghost` (toolbars), `outline` (on surfaces, bordered), `solid` (accent, for a single emphasised action), `active` (accent-soft or raised active state, used for highlighter toggle).
- Sizes: `sm` 32, `md` 36 (default), `lg` 44 (mobile). Shape `square` (default) or `round`. States: default, disabled.
- Holds an R5Icon child. Always needs an accessible label.

### Input (R5Field)
- Label above, 13px. Input height: `md` standard, `lg` for mobile forms. Surface fill, border-strong 1px, 8px radius.
- States: default; `focus` (accent border + focus ring); `error` (danger border; message below in danger, via the hint slot); `disabled` (muted fill, fg-subtle text). Placeholder text uses fg-subtle.
- Optional leading icon (R5Icon child, e.g. search).
- Hint text below in 13px muted (or danger when error).

### Checkbox (R5Checkbox)
- 20px box. Whole row is the hit area. Label slot accepts rich text and links. `checked` yes/no.

### Switch (R5Switch)
- 36x20. `off` = border/muted track; `on` = accent track. Used for instant on/off settings, paired with a label inside R5SettingsRow.

### Tabs (R5Tab) — segmented control
- Track: `display:inline-flex; padding:3px; gap:2px; background:muted; border-radius:9px`.
- Items: `idle` (transparent, fg-muted text) and `active` (surface/raised white chip, fg text). Optional count.
- Used for Library filters on desktop (All, Reading, Finished) and similar.

### Chip (R5Chip) — mobile filter
- 32px pill. `idle` (surface or muted with border, fg-muted) and `active` (ink fill, inverse text). Optional count. Mobile: scroll a row sideways.

### Badge (R5Badge)
- 20px tall pill, 12px text, 500 weight. Tones: `neutral` (muted fill, fg-muted), `accent` (accent-soft, accent-ink), `success` (success-soft, success), `warning` (warning-soft, warning), `danger` (danger-soft, danger). Optional leading icon slot. Copy: "Not started", "Reading", "Finished", "Saving soon", "Not saved".

### Progress (R5Progress)
- `sm` 4px tall (book cards), `md` 6px (resume card, storage, upload). Track muted, fill tone colour: accent (default), success, warning, danger (storage full). `value` is a CSS width like "22%".
- Thin orange-line progress in the landing shelf is a separate component (Progress), not R5Progress.

### Avatar (R5Avatar)
- Initials, accent-soft fill, accent-ink text. Sizes `sm` 28, `md` 32, `lg` 48. Sample initials: MR.

### Book card (R5Book) — library grid tile
- 2:3 cover with default typographic cover: title and author on a calm tint (`cover-blank` family / tints from dot colours), serif title, left border. User-uploaded covers replace it.
- Below cover: title (14/500, one line, ellipsis), author (13 muted), and a status row (20px tall): `reading` = 4px accent bar + percent (12 muted); `new` = "Not started" neutral badge; `done` = "Finished" success badge with check.
- Always-visible "more" icon button (more-v) at top-right of the title row (28px).
- Bookmark ribbon: a Cover with `ribbon` marks the book in progress; the R5Book cover does not show a ribbon in the component.

### CoverTile (library shelf tile, Round 5 landing and shelves)
- Cover with real image (2:3, spine shading) or typographic fallback. Orange (accent) ribbon when it is the book being read now. `state` reading (accent progress bar + meta), new (meta only), done (check + meta).

### Cover (typographic cover)
- 2:3, fills container width, type scales with width. `tone` paper / ink / stone / ember (neutral cover colours). `ribbon` shows the accent bookmark ribbon. Used on the landing and auth shelves.

### Resume card (R5Resume) — "Jump back in"
- Surface card with hairline border. Small cover, meta line (e.g. "Chapter 20 · Read 2 hours ago"), title, author, progress bar and percent line ("22% · 686 pages left"), Resume button (sm). The Library page no longer shows these cards (owner decision). Home dashboard may keep it (see home-analytics.md).

### Banner (R5Banner) — page-level notice
- Tones `info`, `accent`, `warning`, `danger`. Message via `message` attribute. Action slot on the right (outline sm button). Warning for offline and unverified email; accent for "newer progress from another device" with action "Jump there"; danger for load error with "Try again".

### Toast (R5Toast)
- Raised layer, 12px-ish radius, shadow. Tone sets the icon colour: success, danger, info. Optional action slot (ghost or outline sm). Desktop: bottom-right. Mobile: bottom-centre above the dock. Messages in frames: "Middlemarch uploaded" (success, action "Open"), "Couldn't save progress" (danger, action "Try again").

### Menu and menu item (R5Menu, R5MenuItem)
- Menu: raised layer, 10px radius, shadow, optional heading, items and `<hr>` separators.
- Item: 36px (md) or 44px (lg, mobile sheet). Icon slot, label, optional right-aligned hint (shortcut or value, e.g. "Off"). States idle, hover (muted fill). Tone `danger` for destructive (Delete).

### Dialog (R5Dialog)
- Raised, 16px radius. Sizes `sm` 400, `md` 480, `lg` 560. Title, description, close (x), body slot, footer slot (buttons right-aligned, cancel first, primary or danger last).
- Sits over a full-frame scrim (`--color-r5-scrim`).

### Sheet (R5Sheet) — mobile
- Full width bottom sheet, 16px top radius, grabber, title, description, body slot, footer slot (full-width lg buttons, stacked or side by side). Use instead of Dialog or Menu on phones. Over scrim.

### Settings row (R5SettingsRow)
- Label (14/500) and description (13 muted) on the left, control slot on the right (R5Switch, outline sm button, select-like button with updown icon, or text value). Hairline divider below. Mobile: `layout=stack` puts the control under the text.

### Empty state (R5EmptyState)
- Centred. Icon in a soft circle (accent-soft or muted), title (16/600), one body sentence (14 muted), one action button slot.

### Skeleton (R5Skeleton)
- `line` (12px tall), `cover` (2:3), `block` (fills box), `circle`. Width via `w`. Static muted fill (no shimmer required).

### Dock (R5Dock) — mobile bottom nav
- Floating ink pill (nav-bg), 20px above the bottom edge, centred. Items Home, Library, Analytics, Settings; active picks the page. Keep 96px bottom padding on scrolling content.

### Top bar (R5TopBar) — desktop app header
- 64px, sits on paper ground above the white main panel. Brand left. Centred ink pill nav (Home, Library, Analytics, Settings; active = nav-active fill). Right: search trigger (icon), theme toggle (moon in light, sun in dark), account avatar (sm). See shell.md.

### Mobile bar (R5MobileBar) — sub-screens
- 52px app bar. `lead` = back (chevron-left), brand, or none. Centred title. Actions slot on right (R5IconButton lg ghost).
- Main tab screens use a large in-page title (28/600) instead.

### Nav item (NavItem / R4SideItem legacy)
- NavItem: `active` = ink text, sunken fill, orange tick. Listed in the canvas but the desktop shell uses the pill top bar; keep NavItem only for any side-nav use.

### Eyebrow
- Small mono uppercase label with optional accent dot. Used for landing and running heads, e.g. "CH. 38 · P. 412 / 880".

### Cover, Pill, Book (landing-only)
- Landing components: `Pill` (solid = ink, outline, ghost; optional arrow or upload icon), `Button` (landing, primary/secondary/ghost, sizes md/lg), `Book` (landing shelf cover, 2:3, tone dark/light, ribbon, selected ring), `Progress` (thin accent line). Use landing-auth.md for where they appear.

### Status bar (R5StatusBar)
- Mockup chrome only (9:41, signal, wifi, battery). Do not build in the app.

### R5AuthBook — auth book spread
- Decorative hardcover shell behind every auth screen: cover board (accent mixed into nav-bg, 24%), stacked page edges (two offset pages in surface with border-strong), paper, gutter/spine shading. Decorative only: `aria-hidden`, `pointer-events:none`, `z-index:-1`.
- Usage: a container with `position:relative; isolation:isolate`, AuthBook as first child.
- `layout=spread` (desktop): board inset top -11px, bottom -18px, left/right -19px, 12px radius; spine 36px centred; gutter 88px centred; two pages (left = brand/copy, right = form). Folio hidden.
- `layout=page` (mobile): single page, board offset to the left, spine 3px at left edge, gutter 20px at left, folio "i" bottom-right in mono 12px.

### Typographic cover (R5Book default cover, Cover component)
- Title and author set on a calm tint block. Tint per book: one of dot-blue, dot-green, dot-yellow, dot-pink mixed 20 to 24% into surface. Left border 4px at 18% fg. Title serif 500 (Literata), clamp 11 to 15px, up to five lines. Author sans muted 9 to 11px.
- Covers are no longer images in the mockups. Users may upload their own cover (replaces the typographic cover). The "Upload cover" control lives in Edit details.
