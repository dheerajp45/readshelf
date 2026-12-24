import Link from "next/link";
import { LegalSection, LegalShell } from "@/components/legal/legal-shell";
import { buildPageMetadata } from "@/lib/site";

export const metadata = buildPageMetadata({
  title: "Terms of use",
  description: "Plain-English rules for storing and reading books on Readshelf.",
  path: "/terms",
});

const SECTIONS = [
  { id: "private-library", title: "Your library is private" },
  { id: "upload-rights", title: "Only upload what you may store" },
  { id: "limits", title: "Limits" },
  { id: "public-showcase", title: "Optional public showcase" },
  { id: "integrations", title: "Integrations" },
  { id: "complaints", title: "Complaints and takedowns" },
  { id: "deleting-account", title: "Deleting your account" },
  { id: "acceptable-use", title: "Acceptable use" },
] as const;

const inlineLinkClass =
  "font-medium text-r5-accent underline decoration-r5-accent/40 underline-offset-4 transition-colors duration-150 hover:decoration-r5-accent focus-visible:rounded-r5-sm focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none";

/** Product terms from locked decisions (D011, D068, D094, D095). */
export default function TermsPage() {
  return (
    <LegalShell
      current="terms"
      title="Terms of use"
      subtitle="Plain-English rules for keeping your personal books, notes, and reading progress on Readshelf."
      sections={SECTIONS}
    >
      <LegalSection id="private-library" title="Your library is private">
        <p>
          Files you upload are visible only to your account. There is no file sharing, no public
          download links to your books, and no search across other people&apos;s uploads.
        </p>
      </LegalSection>
      <LegalSection id="upload-rights" title="Only upload what you may store">
        <p>
          Upload only PDF or EPUB files you own or have the right to keep. Password-protected or
          DRM-locked files are not accepted. You confirm this when you upload.
        </p>
      </LegalSection>
      <LegalSection id="limits" title="Limits">
        <p>PDF and EPUB only, up to 50 MB per file and 250 MB per account (product quotas).</p>
      </LegalSection>
      <LegalSection id="public-showcase" title="Optional public showcase">
        <p>
          A public profile is off by default. If you turn it on and pick books, visitors can see
          those titles, covers, and reading progress — not your files, highlights, or notes.
        </p>
      </LegalSection>
      <LegalSection id="integrations" title="Integrations">
        <p>
          You may register HTTPS webhooks to receive activity notifications on a URL you control.
          You are responsible for that endpoint and for keeping any signing secret private.
        </p>
      </LegalSection>
      <LegalSection id="complaints" title="Complaints and takedowns">
        <p>
          If you believe content infringes your rights, use{" "}
          <Link className={inlineLinkClass} href="/report">
            Report content
          </Link>
          . Valid complaints lead to removal; accounts with repeated valid complaints may be
          disabled.
        </p>
      </LegalSection>
      <LegalSection id="deleting-account" title="Deleting your account">
        <p>
          You can delete your account from Settings after signing in again with Google and
          confirming the account. Your files and reading data are removed from the service.
        </p>
      </LegalSection>
      <LegalSection id="acceptable-use" title="Acceptable use">
        <p>
          Do not use the service to redistribute copyrighted books, attack other systems (including
          via webhooks), or bypass security controls. We may disable accounts that abuse the
          service.
        </p>
      </LegalSection>
    </LegalShell>
  );
}
