import type { Metadata } from "next";
import { LegalSection, LegalShell } from "@/components/legal/legal-shell";

export const metadata: Metadata = { title: "Report content" };

/** Copyright / abuse report path (D068, D097). */
export default function ReportPage() {
  const abuseEmail = process.env.NEXT_PUBLIC_ABUSE_EMAIL?.trim() || null;

  return (
    <LegalShell title="Report content">
      <LegalSection title="What to report">
        <p>
          Use this page if you believe a Readshelf account is storing a file they are not allowed to keep, or
          if a public showcase is being misused. This is for rights holders and serious abuse — not general
          support.
        </p>
      </LegalSection>
      <LegalSection title="How to contact us">
        {abuseEmail ? (
          <p>
            Email{" "}
            <a className="text-primary hover:underline" href={`mailto:${abuseEmail}`}>
              {abuseEmail}
            </a>
            . Include: your contact details, the work claimed, the Readshelf username or book title if known,
            and why you believe the upload is infringing.
          </p>
        ) : (
          <p>
            Set <code className="text-foreground">NEXT_PUBLIC_ABUSE_EMAIL</code> in the web env (see{" "}
            <code className="text-foreground">apps/web/.env.example</code>) so this page shows a mailto link.
            Until that is set, contact the project owner through the channel you publish with the app.
          </p>
        )}
      </LegalSection>
      <LegalSection title="What we do">
        <ol className="mt-2 list-decimal space-y-2 pl-5">
          <li>Review the complaint for enough detail to act.</li>
          <li>
            If valid, remove the book (owner script) and record a moderation action; notify the user when
            appropriate.
          </li>
          <li>
            Repeated valid complaints against the same account may lead to account disable (sessions ended,
            sign-in refused) while keeping a moderation record.
          </li>
        </ol>
      </LegalSection>
      <LegalSection title="Not a redistribution site">
        <p>
          Readshelf is a private library. There are no public file links and no cross-user upload discovery.
          Showcase never exposes book files.
        </p>
      </LegalSection>
    </LegalShell>
  );
}
