"use client";

import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { AccountPanel } from "@/components/settings/account-panel";
import { AnalyticsPanel } from "@/components/settings/analytics-panel";
import { AppearancePanel } from "@/components/settings/appearance-panel";
import { DeleteAccountDialog } from "@/components/settings/delete-account-dialog";
import { DevicesPanel } from "@/components/settings/devices-panel";
import { IntegrationsPanel } from "@/components/settings/integrations-panel";
import { ReadingPanel } from "@/components/settings/reading-panel";
import {
  SettingsPanel,
  SettingsRow,
  SettingsSection,
} from "@/components/settings/settings-ui";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/lib/queries";
import { cn } from "@/lib/utils";

const SECTIONS = [
  { id: "settings-account", label: "Account" },
  { id: "settings-reading", label: "Reading" },
  { id: "settings-analytics", label: "Analytics" },
  { id: "settings-appearance", label: "Appearance" },
  { id: "settings-devices", label: "Devices" },
  { id: "settings-integrations", label: "Integrations" },
  { id: "settings-danger", label: "Danger zone" },
] as const;

function useActiveSection() {
  const [active, setActive] = useState<string>(SECTIONS[0].id);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      let current: string = SECTIONS[0].id;
      for (const section of SECTIONS) {
        const element = document.getElementById(section.id);
        if (element && element.getBoundingClientRect().top <= 160) {
          current = section.id;
        }
      }
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) {
        frame = window.requestAnimationFrame(update);
      }
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) {
        window.cancelAnimationFrame(frame);
      }
    };
  }, []);

  return [active, setActive] as const;
}

function SectionNavLink({
  id,
  label,
  active,
  mobile,
  onSelect,
}: {
  id: string;
  label: string;
  active: boolean;
  mobile?: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <a
      href={`#${id}`}
      aria-current={active ? "location" : undefined}
      onClick={() => onSelect(id)}
      className={cn(
        "focus-visible:ring-ring relative inline-flex min-h-11 items-center rounded-md text-[14px] font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none",
        mobile ? "px-3" : "w-full px-3.5",
        active
          ? "text-foreground"
          : "text-muted-foreground hover:text-foreground",
        mobile && active ? "bg-card shadow-sm" : "",
      )}
    >
      {!mobile && active ? (
        <span
          aria-hidden="true"
          className="bg-brand-accent absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-[2px]"
        />
      ) : null}
      {label}
    </a>
  );
}

function DangerZone() {
  const me = useMe();
  return (
    <SettingsPanel>
      <SettingsRow
        label="Delete account"
        description="Permanently deletes your account, uploaded books, reading progress, highlights, bookmarks, notes, devices, and webhooks."
      >
        {me.data ? (
          <DeleteAccountDialog email={me.data.user.email} />
        ) : (
          <Skeleton className="h-11 w-36" />
        )}
      </SettingsRow>
    </SettingsPanel>
  );
}

export function SettingsView() {
  const [active, setActive] = useActiveSection();

  return (
    <div className="mx-auto w-full max-w-[1040px]">
      <header className="max-w-[856px] border-b pb-7">
        <h1 className="font-serif text-[30px] leading-[1.15] font-medium tracking-[-0.02em] sm:text-[34px]">
          Settings
        </h1>
        <p className="text-muted-foreground mt-1.5 text-[15.5px]">
          Make Readshelf feel right for you.
        </p>
      </header>

      <nav
        aria-label="Settings sections"
        className="flex flex-wrap items-center gap-1 border-b py-3 lg:hidden"
      >
        {SECTIONS.map((section) => (
          <SectionNavLink
            key={section.id}
            id={section.id}
            label={section.label}
            active={active === section.id}
            mobile
            onSelect={setActive}
          />
        ))}
      </nav>

      <div className="flex flex-col items-start gap-10 pt-7 lg:flex-row lg:pt-9">
        <nav
          aria-label="Settings sections"
          className="hidden w-[176px] shrink-0 flex-col gap-1 lg:sticky lg:top-8 lg:flex"
        >
          {SECTIONS.map((section) => (
            <SectionNavLink
              key={section.id}
              id={section.id}
              label={section.label}
              active={active === section.id}
              onSelect={setActive}
            />
          ))}
        </nav>

        <div className="w-full min-w-0 max-w-[640px] space-y-12">
          <SettingsSection
            id="settings-account"
            title="Account"
            description="Your identity, profile name, and private-by-default shelf visibility."
          >
            <AccountPanel />
          </SettingsSection>

          <SettingsSection
            id="settings-reading"
            title="Reading"
            description="Defaults used when a reflowable book opens. Changes you make inside a book apply immediately and are remembered for that book, overriding these defaults. Fixed-page PDFs keep their own layout and zoom."
          >
            <ReadingPanel />
          </SettingsSection>

          <SettingsSection
            id="settings-analytics"
            title="Analytics"
            description="Your timezone determines reading days, weekly totals, and streaks."
          >
            <AnalyticsPanel />
          </SettingsSection>

          <SettingsSection
            id="settings-appearance"
            title="Appearance"
            description="The app theme for your library, notes, and settings. Your book reading paper is configured separately under Reading."
          >
            <AppearancePanel />
          </SettingsSection>

          <SettingsSection
            id="settings-devices"
            title="Devices"
            description="Browsers and devices signed in to your Readshelf account."
          >
            <DevicesPanel />
            <p className="text-muted-foreground mt-2 text-[13px] leading-[1.55]">
              <span className="text-foreground font-medium">Install Readshelf:</span> in Chrome or
              Edge, choose <span className="text-foreground">Install app</span> or{" "}
              <span className="text-foreground">Add to Home screen</span>; on iPhone or iPad, use
              Share → <span className="text-foreground">Add to Home Screen</span>. Book files still
              need the network — books aren&apos;t stored offline.
            </p>
          </SettingsSection>

          <SettingsSection
            id="settings-integrations"
            title="Integrations"
            description="Optional outgoing event delivery for your personal tools. Personal API keys are not part of this release."
          >
            <details className="bg-card group overflow-hidden rounded-lg border">
              <summary className="hover:bg-secondary/30 focus-visible:ring-ring flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 transition-colors focus-visible:ring-2 focus-visible:outline-none sm:px-6 [&::-webkit-details-marker]:hidden">
                <div className="min-w-0">
                  <p className="text-[15px] font-medium">Webhooks</p>
                  <p className="text-muted-foreground mt-0.5 text-[13.5px] leading-[1.55]">
                    Send highlight, bookmark, note, progress, and reading-session events to your
                    own HTTPS endpoint.
                  </p>
                </div>
                <ChevronDown
                  className="text-muted-foreground size-4 shrink-0 transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none"
                  aria-hidden="true"
                />
              </summary>
              <div className="border-t">
                <IntegrationsPanel />
              </div>
            </details>
          </SettingsSection>

          <SettingsSection
            id="settings-danger"
            title="Danger zone"
            className="border-t pt-8"
          >
            <DangerZone />
          </SettingsSection>
        </div>
      </div>
    </div>
  );
}
