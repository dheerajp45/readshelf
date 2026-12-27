"use client";

import { ExportChoices } from "@/components/export/export-choices";
import { SettingsPanel, SettingsRow } from "@/components/settings/settings-ui";

export function ExportPanel() {
  return (
    <SettingsPanel>
      <SettingsRow
        layout="stack"
        label="Export all highlights and notes"
        description="Highlights, notes and bookmarks from every book, together in one file."
      >
        <div className="max-w-[420px]">
          <ExportChoices bookId={null} />
        </div>
      </SettingsRow>
    </SettingsPanel>
  );
}
