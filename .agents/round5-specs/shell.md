# Signed-in app shell

Covers the desktop shell (top bar), the mobile shell (dock and bars), navigation order, the account avatar, the theme toggle and the page header pattern.

## Desktop shell (>= 1280 wide frames; app desktop layout from ~1024px up)

Structure (every desktop app frame):
- Page background: `--color-r5-bg` (paper). Body margin 0.
- **R5TopBar** at the top, full width, height 64px, `display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; padding: 0 20px 0 24px`.
- **Main panel** below it: white `--color-r5-surface`, 1px `--color-r5-border`, radius 12px, margin `0 8px 8px`, padding `32px 40px 48px` (Settings and Analytics use 40px bottom; Reader has no shell). Min height 728px.
- Content max width ~1120px inside the panel (Analytics, Settings use max-width 1120 / 720 columns).

### Top bar contents (left to right)
1. **Brand** (left column): accent mark 28x28, radius 8px, on-accent library icon, then the wordmark **Readshelf** (15px / 600, letter-spacing -0.01em). Gap 10px.
2. **Pill nav** (centre column): ink pill (`--color-r5-nav-bg`, 1px `--color-r5-nav-edge`, radius 999px, padding 4px, soft shadow). Four links, in this order:
   - **Home**
   - **Library**
   - **Analytics**
   - **Settings**
   Each link: 34px tall, 16px side padding, 14px / 500, idle ink `--color-r5-nav-ink`. Active: white (`--color-r5-nav-active`) pill with ink text (`--color-r5-nav-active-ink`), weight 600.
3. **Right cluster** (gap 8px, justify end):
   - **Search trigger**: 220px wide, 36px tall, 1px border, radius 8px, surface fill. Search icon, placeholder "Search books", and a `Ctrl K` keyboard hint (mono-style kbd, 11px, border). Opens library search (behaviour not drawn).
   - **Theme toggle**: 36x36 icon button. Shows the **moon** icon in light theme and the **sun** icon in dark theme (R5TopBar `theme=moon|sun`).
   - **Account avatar**: R5Avatar size md (32px), accent-soft fill, accent-ink initials. Sample: **MR**.

### Account menu
- No account menu frame exists in the canvas. The avatar is the entry point for the account menu; the menu contents are not drawn. Sign out and device management live in Settings (Devices).
- OPEN QUESTION: confirm the account menu items (e.g. Settings, Sign out). Do not invent items; build only what the owner confirms.

### Active page
- The current page link uses the active pill style. Pages: `active="home"`, `"library"`, `"analytics"`, `"settings"`. Non-shell pages (errors, legal) use `active="none"`.

### Page header pattern (inside the main panel)
- H1: 28px / 600 / letter-spacing -0.025em / line-height 1.2. Examples: **Library**, **Home**, **Analytics**, **Settings**.
- Subline directly below (margin-top 6px): 14px, muted. Examples:
  - Library: "13 books · 37.4 MB of 250 MB used"
  - Home: "Your reading time across devices, in Asia/Kolkata."
  - Analytics: "Reading days follow your account timezone, Asia/Kolkata. Completed books and saved book progress are private to you."
  - Settings: "Make Readshelf feel right for you."
- Primary action right-aligned on the same row (flex, space-between, align centre). Library: **Upload book** (primary md with upload icon). Home: **View analytics** (outline md with chart icon) and **Open library** (ghost md). Only one primary per view.
- Sections below the header are separated by 40px.

## Mobile shell (390 x 844)

### Tab screens (Home, Library, Analytics, Settings)
- **R5StatusBar** first (chrome mockup only: 9:41, signal, wifi, battery). Do not build in the app; the phone provides its own.
- Large in-page title (H1 28/600) at 16px side padding, subline 14 muted. No top app bar.
- Content with 96px bottom padding so nothing hides under the dock.
- **R5Dock** as a direct child of the body, floating. Active = current page.
  - Floating ink pill (`--color-r5-nav-bg`), centred, 20px above the bottom edge.
  - Four items: **Home**, **Library**, **Analytics**, **Settings** (order as desktop).
  - Active item uses the nav-active token fill.
- Upload and other primary actions on mobile are in the page content, not the dock.

### Sub-screens (settings sections, dialogs-as-pages, book details)
- **R5MobileBar** (52px): `lead=back` (chevron-left), centred title, actions slot on the right (R5IconButton size lg ghost). Used for Settings sections, Edit details, Book actions as page, Reader.
- Keep the dock hidden on sub-screens (no dock on the reader; settings sub-screens use the back bar).

### Sheets and menus on mobile
- Menus (book actions) and dialogs become **R5Sheet** (bottom sheet, 16px top radius, grabber, scrim behind). Items are size lg (44px).
- Full-width buttons (size lg) stacked or side by side in the sheet footer.

### Signed-out pages
- Own light header (no TopBar, no dock): brand left, theme toggle, **Sign in** and **Start your shelf**. Used by landing, auth, legal, public shelf.

## Theme toggle
- Light and dark are the two app themes (`data-doop-theme="dark"` in frames). Match system is an option in Settings > Appearance (Light / Dark / Match system).
- The top bar toggle is an icon only (moon in light, sun in dark). Signed-out pages use a ghost md button labelled **Dark** with a moon icon (in light) as drawn in auth and legal frames.
- Reader Night theme makes the bars dark too (see reader.md).

## Navigation rules
- Order everywhere: Home, Library, Analytics, Settings.
- "Log reading": keep the existing Log reading entry in the live app, styled to match the R5 buttons and menus. It is not drawn in the mockups.

## Open questions (shell)
1. Account menu contents (avatar click): no frame. Confirm the items.
2. Search (top bar trigger): no results frame beyond the Library search states; behaviour of Ctrl K is not drawn.
3. Dock labels: text labels for Home, Library, Analytics, Settings are assumed from the nav order; confirm the mobile dock shows icon plus label or icon only.
