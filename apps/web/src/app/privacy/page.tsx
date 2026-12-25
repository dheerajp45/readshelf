import Link from "next/link";
import { LegalSection, LegalShell } from "@/components/legal/legal-shell";
import { CONTACT_EMAIL } from "@/lib/contact";
import { buildPageMetadata } from "@/lib/site";

export const metadata = buildPageMetadata({
  title: "Privacy",
  description: "What Readshelf stores, who hosts it, how long it is kept, and how to delete it.",
  path: "/privacy",
});

const SECTIONS = [
  { id: "what-we-store", title: "What we store" },
  { id: "how-we-use-it", title: "How we use it" },
  { id: "signing-in", title: "Signing in" },
  { id: "cookies-and-browser-storage", title: "Cookies and browser storage" },
  { id: "visit-statistics", title: "Visit statistics" },
  { id: "where-it-is-kept", title: "Where it is kept" },
  { id: "what-can-be-public", title: "What can be public" },
  { id: "retention-and-deletion", title: "Retention and deletion" },
  { id: "contact", title: "Contact" },
] as const;

const inlineLinkClass =
  "font-medium text-r5-accent underline decoration-r5-accent/40 underline-offset-4 transition-colors duration-150 hover:decoration-r5-accent focus-visible:rounded-r5-sm focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none";

const listClass = "list-disc space-y-2 pl-5";

/** Describes what the code does. Check it against schema.prisma when stored data changes. */
export default function PrivacyPage() {
  return (
    <LegalShell
      current="privacy"
      title="Privacy"
      subtitle="What Readshelf stores to run your library, what stays private, and how deletion works."
      sections={SECTIONS}
    >
      <LegalSection id="what-we-store" title="What we store">
        <ul className={listClass}>
          <li>
            <strong>Your account:</strong> name, email address, whether the email is verified, a
            link to your Google profile picture, your Google account identifier and sign-in tokens
            (encrypted), and when you accepted the terms. If you set a password, we store only a
            hash of it, never the password itself.
          </li>
          <li>
            <strong>Signed-in browsers:</strong> for each sign-in, the IP address, the browser and
            system it came from, and when it was made and last used.
          </li>
          <li>
            <strong>Browser records for sync:</strong> a name such as &ldquo;Chrome&rdquo; and when
            it was last active, so your place can follow you between browsers.
          </li>
          <li>
            <strong>Your books:</strong> the files you upload, covers, titles, authors and page
            counts, and your confirmation that you may store each file.
          </li>
          <li>
            <strong>Your reading:</strong> your place in each book, highlights with the highlighted
            text, bookmarks, notes, reading sessions with start and end times, reading you log from
            paper books, reading settings and timezone.
          </li>
          <li>
            <strong>An activity record:</strong> events such as &ldquo;highlight created&rdquo; or
            &ldquo;progress updated&rdquo;, without the text of your notes or highlights.
          </li>
          <li>
            <strong>Public shelf settings:</strong> your shelf address, the books you chose to show,
            and whether you share reading activity.
          </li>
          <li>
            <strong>Webhooks, if you add any:</strong> the address, its signing secret (encrypted)
            and a log of deliveries.
          </li>
        </ul>
      </LegalSection>
      <LegalSection id="how-we-use-it" title="How we use it">
        <p>
          To run the library and reader, keep your place across browsers, show your reading
          statistics, protect accounts, answer you, act on reports, and send webhooks you set up. We
          don&apos;t sell your data, show ads, or let other users open your files.
        </p>
        <p>
          The people who run Readshelf can reach stored data when they need to fix a problem or act
          on a report.
        </p>
      </LegalSection>
      <LegalSection id="signing-in" title="Signing in">
        <p>
          New accounts are created with Google. We ask Google for your basic profile and email
          address, not for access to Gmail or other Google data. Some accounts also sign in with an
          email and password. We may write to your email about support, security or your account. We
          don&apos;t send marketing email.
        </p>
      </LegalSection>
      <LegalSection id="cookies-and-browser-storage" title="Cookies and browser storage">
        <p>
          A sign-in cookie keeps you signed in. Scripts on the page can&apos;t read it. Short-lived
          cookies are also used while you sign in with Google.
        </p>
        <p>
          Your browser also stores small settings for Readshelf, such as the light or dark theme,
          library sorting and an identifier for this browser. It also keeps your last place in a
          book, a note that couldn&apos;t be saved yet, and a running paper-reading timer. Signing
          out clears the reading data.
        </p>
      </LegalSection>
      <LegalSection id="visit-statistics" title="Visit statistics">
        <p>
          We use Vercel Analytics to count visits. It receives the address of the page you open, the
          site you came from, your approximate location, and your browser, system and device type.
          The page address can include the internal ID of a book you open or the name of a public
          shelf, but not book titles, notes or highlights. Vercel Analytics doesn&apos;t use
          cookies.
        </p>
      </LegalSection>
      <LegalSection id="where-it-is-kept" title="Where it is kept">
        <p>These companies process data for Readshelf:</p>
        <ul className={listClass}>
          <li>Vercel: the website and visit statistics.</li>
          <li>Render: the server that handles your requests.</li>
          <li>Neon: the database, with everything listed above except the book and cover files.</li>
          <li>Cloudflare R2: private storage for book and cover files.</li>
          <li>Google: sign-in.</li>
        </ul>
        <p>
          Your data may be stored or handled outside your country. These companies may keep their
          own technical logs, such as IP addresses and requests, under their own policies. We also
          log security events, such as failed sign-ins, with a shortened IP address and, when you
          are signed in, your internal account ID.
        </p>
      </LegalSection>
      <LegalSection id="what-can-be-public" title="What can be public">
        <p>
          Nothing, unless you turn on the public shelf. Then anyone with the address can see your
          display name, shelf address, and the title, author, file type and reading progress of the
          books you ticked.
        </p>
        <p>
          Sharing reading activity is a second switch, also off by default. It shows how long you
          read on each day of the past year, including time you logged from paper books. Books you
          didn&apos;t tick are counted together as &ldquo;Private books&rdquo;, without titles.
        </p>
        <p>Book files, uploaded covers, highlights, bookmarks and notes are never public.</p>
      </LegalSection>
      <LegalSection id="retention-and-deletion" title="Retention and deletion">
        <ul className={listClass}>
          <li>We keep your library and reading history until you delete them or your account.</li>
          <li>
            Deleting a book removes its file, cover, notes, highlights, bookmarks and reading
            history.
          </li>
          <li>
            Deleting a note, highlight or bookmark erases its text right away. An empty marker stays
            so your other browsers remove it too.
          </li>
          <li>Activity events and webhook delivery logs are kept for 90 days.</li>
          <li>
            Records that stop the same request from being saved twice are kept for 7 days. They can
            contain text you saved, such as a reading log, an earlier version of a note, or notes
            in a book you deleted, until then.
          </li>
          <li>Browser records that go unused for a year are removed. Expired sign-ins are too.</li>
        </ul>
        <p>
          You can delete your account in{" "}
          <Link className={inlineLinkClass} href="/settings/danger">
            Settings
          </Link>
          . This removes your account, books, files and reading data. If a file can&apos;t be
          removed at once, we keep trying until it is. Our database host keeps a short restore
          history, so deleted rows can remain there briefly.
        </p>
        <p>
          If a book was removed or an account was disabled after a report, we keep a record of that
          action, with the account&apos;s internal ID, the book title and the reason, even after the
          account is deleted.
        </p>
      </LegalSection>
      <LegalSection id="contact" title="Contact">
        <p>
          For privacy questions, or to ask for a copy, correction or deletion of your data,{" "}
          {CONTACT_EMAIL ? (
            <>
              write to{" "}
              <a className={`break-all ${inlineLinkClass}`} href={`mailto:${CONTACT_EMAIL}`}>
                {CONTACT_EMAIL}
              </a>
              .
            </>
          ) : (
            <>
              use the contact on the{" "}
              <Link className={inlineLinkClass} href="/report#how-to-contact-us">
                Report page
              </Link>
              .
            </>
          )}
        </p>
      </LegalSection>
    </LegalShell>
  );
}
