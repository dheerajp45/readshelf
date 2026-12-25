import { LegalSection, LegalShell } from "@/components/legal/legal-shell";
import { CONTACT_EMAIL } from "@/lib/contact";
import { buildPageMetadata } from "@/lib/site";

export const metadata = buildPageMetadata({
  title: "Report content",
  description: "How rights holders and visitors can report copyright infringement or abuse.",
  path: "/report",
});

const SECTIONS = [
  { id: "what-to-report", title: "What to report" },
  { id: "how-to-contact-us", title: "How to contact us" },
  { id: "what-we-do", title: "What we do" },
  { id: "not-redistribution", title: "Not a redistribution site" },
] as const;

/** Copyright / abuse report path (D068, D097). */
export default function ReportPage() {
  return (
    <LegalShell
      current="report"
      title="Report content"
      subtitle="How rights holders can report infringing uploads or misuse of a public shelf."
      sections={SECTIONS}
    >
      <LegalSection id="what-to-report" title="What to report">
        <p>
          Use this page if you believe a Readshelf account is storing a file they are not allowed to
          keep, or if a public shelf is being misused. You can use the same contact for privacy
          requests and for help with getting into your account.
        </p>
      </LegalSection>
      <LegalSection id="how-to-contact-us" title="How to contact us">
        {CONTACT_EMAIL ? (
          <>
            <div className="legal-contact-callout">
              <p className="text-r5-fg-muted text-[13px] font-medium">Contact address</p>
              <a
                className="rounded-r5-sm text-r5-accent decoration-r5-accent/40 hover:decoration-r5-accent inline-flex min-h-11 items-center font-mono text-[15px] font-medium break-all underline underline-offset-4 transition-colors duration-150 focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none"
                href={`mailto:${CONTACT_EMAIL}`}
              >
                {CONTACT_EMAIL}
              </a>
            </div>
            <p>
              For a copyright report, include your contact details, the work it is about, the shelf
              address or book title if you know it, and why you believe the upload is not allowed.
              For account help, write from the email address of the account.
            </p>
          </>
        ) : (
          <div className="legal-contact-callout">
            <p className="text-r5-fg text-[15px] leading-[1.6]">
              A contact address hasn&apos;t been published yet. It will appear here.
            </p>
          </div>
        )}
      </LegalSection>
      <LegalSection id="what-we-do" title="What we do">
        <ol className="list-decimal space-y-2 pl-5">
          <li>Check that the report has enough detail to act on.</li>
          <li>If the report is valid, remove the book and keep a record of the action.</li>
          <li>Disable accounts that get repeated valid reports.</li>
        </ol>
      </LegalSection>
      <LegalSection id="not-redistribution" title="Not a redistribution site">
        <p>
          Readshelf is a private library. There are no public file links and no cross-user upload
          discovery. A public shelf never gives access to book files.
        </p>
      </LegalSection>
    </LegalShell>
  );
}
