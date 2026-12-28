/**
 * Settings sections in display order (D110). Shared by the desktop page, the phone index
 * and the /settings/<slug> routes, so no "use client" here.
 */
export const SETTINGS_SECTIONS = [
  {
    slug: "account",
    label: "Account",
    summary: "Profile, sign-in and public shelf",
    description: "Your identity, profile name, and private-by-default shelf visibility.",
    /** Row and group labels inside the section, so the search finds them by name. */
    terms: [
      "Display name",
      "Email",
      "Member since",
      "Storage",
      "Sign out",
      "Sign-in methods",
      "Google",
      "Password",
      "Public shelf",
      "Share reading activity",
      "Shelf address",
      "Books on the public shelf",
    ],
  },
  {
    slug: "reading",
    label: "Reading",
    summary: "Paper theme, font size and line spacing",
    description:
      "Defaults used when a reflowable book opens. Changes you make inside a book apply immediately and are remembered for that book, overriding these defaults. Fixed-page PDFs keep their own layout and zoom.",
    terms: ["Reader paper theme", "Default font size", "Line spacing"],
  },
  {
    slug: "analytics",
    label: "Analytics",
    summary: "Timezone and yearly reading goal",
    description: "Your timezone determines reading days, weekly totals, and streaks.",
    terms: ["Reading timezone", "Private analytics", "Yearly goal"],
  },
  {
    slug: "appearance",
    label: "Appearance",
    summary: "Light, dark or match system",
    description:
      "The app theme for your library, notes, and settings. Your book reading paper is configured separately under Reading.",
    terms: ["Theme"],
  },
  {
    slug: "export",
    label: "Export",
    summary: "Save all your highlights and notes",
    description: "Keep your own copy of what you marked while reading.",
    terms: ["Export all highlights and notes", "Download", "Markdown", "CSV"],
  },
  {
    slug: "devices",
    label: "Signed-in browsers",
    summary: "See and sign out other browsers",
    description:
      "Every browser signed in to your account. Sign out any you don't use or don't recognise.",
    terms: ["Devices", "Sessions", "Install Readshelf"],
  },
  {
    slug: "integrations",
    label: "Integrations",
    summary: "Webhooks for your own tools",
    description:
      "Optional outgoing event delivery for your personal tools. Personal API keys are not part of this release.",
    terms: ["Webhooks"],
  },
  {
    slug: "danger",
    label: "Danger zone",
    summary: "Delete your account",
    description: null,
    terms: ["Delete account"],
  },
] as const;

export type SettingsSlug = (typeof SETTINGS_SECTIONS)[number]["slug"];

export function findSettingsSection(slug: string) {
  return SETTINGS_SECTIONS.find((section) => section.slug === slug);
}

/** The section named by a `#settings-<slug>` anchor. */
export function findSettingsSectionByHash(hash: string) {
  return SETTINGS_SECTIONS.find((section) => hash === `#settings-${section.slug}`);
}

export function matchSettingsSections(query: string) {
  const term = query.trim().toLocaleLowerCase();
  return SETTINGS_SECTIONS.filter(
    ({ label, terms }) =>
      !term || [label, ...terms].some((name) => name.toLocaleLowerCase().includes(term)),
  );
}
