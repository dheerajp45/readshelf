import type { Metadata } from "next";
import { Brand } from "@/components/brand";

export const metadata: Metadata = { title: "Terms (draft)" };

/**
 * Draft summary of the product rules already decided (D011, D068, D094).
 * The final legal text is pending review (P007) and will replace this page before a public launch.
 */
export default function TermsPage() {
  return (
    <div className="mx-auto w-full max-w-2xl px-6 py-10">
      <Brand />
      <article className="mt-12">
        <h1 className="font-serif text-[32px] leading-tight font-medium">Terms of use</h1>
        <p className="mt-3 rounded-md border bg-card px-4 py-3 text-sm text-muted-foreground">
          Draft. These are the rules the service is built around; the final legal wording is still being
          reviewed and will replace this page before a public launch.
        </p>

        <div className="mt-10 grid gap-8 leading-relaxed">
          <Rule title="Your library is private">
            Files you upload are visible only to your account. There is no sharing, no public links to files, and
            no search across other people&apos;s uploads.
          </Rule>
          <Rule title="Only upload what you may store">
            Upload only files you own or have the right to keep. Password-protected or DRM-locked files are not
            accepted.
          </Rule>
          <Rule title="Limits">
            PDF and EPUB only, up to 50 MB per file and 250 MB per account.
          </Rule>
          <Rule title="Complaints and takedowns">
            If you believe a file infringes your rights, contact us via the report page. When a complaint looks
            valid, we may remove the file from the account and email the account holder at the address they
            signed up with. Accounts with repeated valid complaints may be disabled.
          </Rule>
          <Rule title="Deleting your account">
            You can delete your account at any time from Settings. Your files and reading data are removed.
          </Rule>
        </div>
      </article>
    </div>
  );
}

function Rule({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="font-serif text-xl font-medium">{title}</h2>
      <p className="mt-2 text-muted-foreground">{children}</p>
    </section>
  );
}
