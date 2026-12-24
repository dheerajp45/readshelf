import Link from "next/link";
import { LegalSection, LegalShell } from "@/components/legal/legal-shell";
import { buildPageMetadata } from "@/lib/site";

export const metadata = buildPageMetadata({
  title: "Privacy",
  description: "What Readshelf stores, how it is used, and how to delete your account.",
  path: "/privacy",
});

const SECTIONS = [
  { id: "what-we-store", title: "What we store" },
  { id: "how-we-use-it", title: "How we use it" },
  { id: "google-sign-in", title: "Google sign-in" },
  { id: "cookies-and-sessions", title: "Cookies and sessions" },
  { id: "what-can-be-public", title: "What can be public" },
  { id: "retention-and-deletion", title: "Retention and deletion" },
  { id: "contact", title: "Contact" },
] as const;

const inlineLinkClass =
  "font-medium text-r5-accent underline decoration-r5-accent/40 underline-offset-4 transition-colors duration-150 hover:decoration-r5-accent focus-visible:rounded-r5-sm focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none";

/** Privacy policy from product decisions (D039, D080, D094, D095, D103). */
export default function PrivacyPage() {
  return (
    <LegalShell
      current="privacy"
      title="Privacy"
      subtitle="What Readshelf stores to run your library, what stays private, and how deletion works."
      sections={SECTIONS}
    >
      <LegalSection id="what-we-store" title="What we store">
        <p>
          Google account details (name, email, profile image and account identifier), your uploaded
          book files in private object storage, and reading activity (progress, highlights,
          bookmarks, notes, devices, settings). Optional: showcase username and which books you
          opted to show publicly.
        </p>
      </LegalSection>
      <LegalSection id="how-we-use-it" title="How we use it">
        <p>
          To run the library and reader, sync across your devices, provide account support, deliver
          webhooks you configured, and operate abuse response (D068 / D097). We do not sell your
          library or open your files to other users.
        </p>
      </LegalSection>
      <LegalSection id="google-sign-in" title="Google sign-in">
        <p>
          Google handles sign-in and account recovery. We request your basic profile and email
          address, not access to your Gmail inbox. We do not store a Readshelf password. We may
          contact your email for support, security or account matters; signing in does not subscribe
          you to marketing emails.
        </p>
      </LegalSection>
      <LegalSection id="cookies-and-sessions" title="Cookies and sessions">
        <p>
          Sign-in uses an HTTP-only session cookie on this site (same-origin{" "}
          <code className="rounded-r5-sm border border-r5-border bg-r5-muted px-1.5 py-0.5 font-mono text-[0.875em] text-r5-fg">
            /api
          </code>{" "}
          proxy). We do not put session secrets in browser JavaScript storage.
        </p>
      </LegalSection>
      <LegalSection id="what-can-be-public" title="What can be public">
        <p>
          Only if you enable a showcase and opt books in: display name, username, book
          titles/authors, typographic covers, and progress percent. Book files and annotations stay
          private.
        </p>
      </LegalSection>
      <LegalSection id="retention-and-deletion" title="Retention and deletion">
        <p>
          You can delete your account in Settings; we remove storage objects and cascade user-owned
          rows. Moderation records may be kept as needed for abuse handling.
        </p>
      </LegalSection>
      <LegalSection id="contact" title="Contact">
        <p>
          Privacy questions and data requests: use the same channel as{" "}
          <Link className={inlineLinkClass} href="/report">
            Report content
          </Link>{" "}
          until a dedicated address is published at launch.
        </p>
      </LegalSection>
    </LegalShell>
  );
}
