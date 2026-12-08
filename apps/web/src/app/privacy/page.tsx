import type { Metadata } from "next";
import { LegalSection, LegalShell } from "@/components/legal/legal-shell";

export const metadata: Metadata = { title: "Privacy" };

/** Privacy policy from product decisions (D039, D080, D094, D095, D086). */
export default function PrivacyPage() {
  return (
    <LegalShell title="Privacy">
      <LegalSection title="What we store">
        <p>
          Account details (name, email, password hash via Better Auth), your uploaded book files in private
          object storage, and reading activity (progress, highlights, bookmarks, notes, devices, settings).
          Optional: showcase username and which books you opted to show publicly.
        </p>
      </LegalSection>
      <LegalSection title="How we use it">
        <p>
          To run the library and reader, sync across your devices, send verify/reset emails, deliver webhooks
          you configured, and operate abuse response (D068 / D097). We do not sell your library or open your
          files to other users.
        </p>
      </LegalSection>
      <LegalSection title="Cookies and sessions">
        <p>
          Sign-in uses an HTTP-only session cookie on this site (same-origin `/api` proxy). We do not put
          session secrets in browser JavaScript storage.
        </p>
      </LegalSection>
      <LegalSection title="What can be public">
        <p>
          Only if you enable a showcase and opt books in: display name, username, book titles/authors,
          typographic covers, and progress percent. Book files and annotations stay private.
        </p>
      </LegalSection>
      <LegalSection title="Retention and deletion">
        <p>
          You can delete your account in Settings; we remove storage objects and cascade user-owned rows.
          Moderation records may be kept as needed for abuse handling.
        </p>
      </LegalSection>
      <LegalSection title="Contact">
        <p>
          Privacy questions and data requests: use the same channel as{" "}
          <a className="text-primary hover:underline" href="/report">
            Report content
          </a>{" "}
          until a dedicated address is published at launch.
        </p>
      </LegalSection>
    </LegalShell>
  );
}
