import type { Metadata } from "next";
import { LegalSection, LegalShell } from "@/components/legal/legal-shell";

export const metadata: Metadata = {
  title: "Report content",
  description: "How rights holders and visitors can report copyright infringement or abuse.",
};

const SECTIONS = [
  { id: "what-to-report", title: "What to report" },
  { id: "how-to-contact-us", title: "How to contact us" },
  { id: "what-we-do", title: "What we do" },
  { id: "not-redistribution", title: "Not a redistribution site" },
] as const;

/** Copyright / abuse report path (D068, D097). */
export default function ReportPage() {
  const abuseEmail = process.env.NEXT_PUBLIC_ABUSE_EMAIL?.trim() || null;

  return (
    <LegalShell
      current="report"
      title="Report content"
      subtitle="How rights holders can report infringing uploads or misuse of a public showcase."
      sections={SECTIONS}
    >
      <LegalSection id="what-to-report" title="What to report">
        <p>
          Use this page if you believe a Readshelf account is storing a file they are not allowed to
          keep, or if a public showcase is being misused. This is for rights holders and serious
          abuse — not general support.
        </p>
      </LegalSection>
      <LegalSection id="how-to-contact-us" title="How to contact us">
        {abuseEmail ? (
          <>
            <div className="legal-contact-callout">
              <p className="text-muted-foreground text-[14px] font-medium">
                Copyright and abuse desk
              </p>
              <a
                className="text-foreground inline-flex min-h-11 items-center font-mono text-[15px] font-medium break-all underline decoration-[var(--border)] underline-offset-4 transition-colors hover:decoration-current"
                href={`mailto:${abuseEmail}`}
              >
                {abuseEmail}
              </a>
            </div>
            <p>
              Include: your contact details, the work claimed, the Readshelf username or book title
              if known, and why you believe the upload is infringing.
            </p>
          </>
        ) : (
          <div className="legal-contact-callout">
            <p className="text-muted-foreground mb-1 text-[14px] font-medium">
              Contact address not configured yet
            </p>
            <p className="text-[15px] leading-[1.6]">
              Set{" "}
              <code className="border-border bg-card rounded border px-1.5 py-0.5 font-mono text-[0.875em]">
                NEXT_PUBLIC_ABUSE_EMAIL
              </code>{" "}
              in the web env (see{" "}
              <code className="border-border bg-card rounded border px-1.5 py-0.5 font-mono text-[0.875em]">
                apps/web/.env.example
              </code>
              ) so this page shows a direct mailto link. Until that is set, contact the project
              owner through the channel published with the app.
            </p>
          </div>
        )}
      </LegalSection>
      <LegalSection id="what-we-do" title="What we do">
        <ol className="list-decimal space-y-2 pl-5">
          <li>Review the complaint for enough detail to act.</li>
          <li>
            If valid, remove the book (owner script) and record a moderation action; notify the user
            when appropriate.
          </li>
          <li>
            Repeated valid complaints against the same account may lead to account disable (sessions
            ended, sign-in refused) while keeping a moderation record.
          </li>
        </ol>
      </LegalSection>
      <LegalSection id="not-redistribution" title="Not a redistribution site">
        <p>
          Readshelf is a private library. There are no public file links and no cross-user upload
          discovery. Showcase never exposes book files.
        </p>
      </LegalSection>
    </LegalShell>
  );
}
