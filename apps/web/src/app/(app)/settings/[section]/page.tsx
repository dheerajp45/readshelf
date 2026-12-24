import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SETTINGS_SECTIONS, findSettingsSection } from "@/components/settings/sections";
import { SettingsView } from "@/components/settings/settings-view";

/** Client-heavy settings; skip Next.js instant-nav validation (same as /settings). */
export const instant = false;

export function generateStaticParams() {
  return SETTINGS_SECTIONS.map(({ slug }) => ({ section: slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/settings/[section]">): Promise<Metadata> {
  const section = findSettingsSection((await params).section);
  if (!section) {
    return {};
  }
  return { title: section.slug === "danger" ? section.label : `${section.label} settings` };
}

export default async function SettingsSectionPage({ params }: PageProps<"/settings/[section]">) {
  const section = findSettingsSection((await params).section);
  if (!section) {
    notFound();
  }
  return (
    <Suspense>
      <SettingsView section={section.slug} />
    </Suspense>
  );
}
