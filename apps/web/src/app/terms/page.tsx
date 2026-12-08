import type { Metadata } from "next";
import { LegalSection, LegalShell } from "@/components/legal/legal-shell";

export const metadata: Metadata = { title: "Terms of use" };

/** Product terms from locked decisions (D011, D068, D094, D095). */
export default function TermsPage() {
  return (
    <LegalShell title="Terms of use">
      <LegalSection title="Your library is private">
        <p>
          Files you upload are visible only to your account. There is no file sharing, no public
          download links to your books, and no search across other people&apos;s uploads.
        </p>
      </LegalSection>
      <LegalSection title="Only upload what you may store">
        <p>
          Upload only PDF or EPUB files you own or have the right to keep. Password-protected or
          DRM-locked files are not accepted. You confirm this when you upload.
        </p>
      </LegalSection>
      <LegalSection title="Limits">
        <p>PDF and EPUB only, up to 50 MB per file and 250 MB per account (product quotas).</p>
      </LegalSection>
      <LegalSection title="Optional public showcase">
        <p>
          A public profile is off by default. If you turn it on and pick books, visitors can see
          those titles, covers, and reading progress — not your files, highlights, or notes.
        </p>
      </LegalSection>
      <LegalSection title="Integrations">
        <p>
          You may register HTTPS webhooks to receive activity notifications on a URL you control.
          You are responsible for that endpoint and for keeping any signing secret private.
        </p>
      </LegalSection>
      <LegalSection title="Complaints and takedowns">
        <p>
          If you believe content infringes your rights, use{" "}
          <a className="text-primary hover:underline" href="/report">
            Report content
          </a>
          . Valid complaints lead to removal; accounts with repeated valid complaints may be
          disabled.
        </p>
      </LegalSection>
      <LegalSection title="Deleting your account">
        <p>
          You can delete your account from Settings after signing in again with Google and
          confirming the account. Your files and reading data are removed from the service.
        </p>
      </LegalSection>
      <LegalSection title="Acceptable use">
        <p>
          Do not use the service to redistribute copyrighted books, attack other systems (including
          via webhooks), or bypass security controls. We may disable accounts that abuse the
          service.
        </p>
      </LegalSection>
    </LegalShell>
  );
}
