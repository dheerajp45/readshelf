"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import {
  SegmentedControl,
  SettingsPanel,
  SettingsRow,
} from "@/components/settings/settings-ui";

const OPTIONS = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "Match system" },
] as const;

export function AppearancePanel() {
  const { theme, setTheme } = useTheme();
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!status) {
      return;
    }
    const timer = window.setTimeout(() => setStatus(null), 2500);
    return () => window.clearTimeout(timer);
  }, [status]);

  return (
    <div>
      <SettingsPanel>
        <SettingsRow
          label="Theme"
          description="Saved on this browser and applied immediately."
        >
          <SegmentedControl
            label="App theme"
            value={theme ?? null}
            options={OPTIONS}
            onChange={(next) => {
              setTheme(next);
              setStatus(`Saved. Appearance set to ${next === "system" ? "match system" : next}.`);
            }}
          />
        </SettingsRow>
      </SettingsPanel>
      <p
        role="status"
        aria-live="polite"
        className="text-muted-foreground mt-2 min-h-6 text-[13px]"
      >
        {status ?? "App appearance and your book paper theme are separate preferences."}
      </p>
    </div>
  );
}
