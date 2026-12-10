import Link from "next/link";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import "./legal-shell.css";

export type LegalDoc = "terms" | "privacy" | "report";

export type LegalSectionLink = {
  id: string;
  title: string;
};

const DOCS: ReadonlyArray<{ id: LegalDoc; href: string; label: string }> = [
  { id: "terms", href: "/terms", label: "Terms of use" },
  { id: "privacy", href: "/privacy", label: "Privacy" },
  { id: "report", href: "/report", label: "Report content" },
];

/** Shared chrome for public legal pages (`/terms`, `/privacy`, `/report`). */
export function LegalShell({
  current,
  title,
  subtitle,
  sections,
  children,
}: {
  current: LegalDoc;
  title: string;
  subtitle: string;
  sections: ReadonlyArray<LegalSectionLink>;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-background text-foreground flex min-h-dvh flex-col">
      <header className="border-border bg-background border-b">
        <div className="mx-auto flex min-h-[60px] w-full max-w-[1024px] items-center justify-between gap-3 px-4 sm:px-5">
          <Brand className="min-h-11 px-1" />
          <div className="flex items-center gap-2">
            <ThemeToggle showLabel className="bg-card rounded-[5px]" />
            <Link
              href="/sign-in"
              className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex min-h-11 items-center px-2.5 text-[14px] underline decoration-[var(--border)] underline-offset-[3px] transition-colors hover:decoration-current focus-visible:rounded focus-visible:ring-2 focus-visible:outline-none"
            >
              Sign in
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1024px] flex-1 px-4 pt-8 pb-16 sm:px-5">
        <nav className="legal-doc-nav" aria-label="Legal documents">
          {DOCS.map((doc) => (
            <Link
              key={doc.id}
              href={doc.href}
              aria-current={doc.id === current ? "page" : undefined}
              className="legal-doc-tab focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none"
            >
              {doc.label}
            </Link>
          ))}
        </nav>

        <div className="legal-layout">
          <aside className="legal-rail" aria-label="On this page">
            <p className="text-muted-foreground mb-2.5 text-[13px] font-medium">On this page</p>
            <ul className="legal-rail-list">
              {sections.map((section) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    className="legal-rail-link focus-visible:ring-ring focus-visible:rounded focus-visible:ring-2 focus-visible:outline-none"
                  >
                    {section.title}
                  </a>
                </li>
              ))}
            </ul>
          </aside>

          <article className="legal-article">
            <header className="border-border mb-8 border-b pb-6">
              <h1 className="font-serif text-[27px] leading-[1.24] font-medium tracking-[-0.015em] sm:text-[30px]">
                {title}
              </h1>
              <p className="text-muted-foreground mt-2 text-[16px] leading-[1.55]">{subtitle}</p>
            </header>
            {children}
          </article>
        </div>
      </main>

      <footer className="border-border mt-auto border-t">
        <div className="text-muted-foreground mx-auto flex w-full max-w-[1024px] flex-wrap items-center justify-between gap-3 px-4 py-5 text-[14px] sm:px-5">
          <span>Readshelf — plain-English product documents.</span>
          <nav className="flex flex-wrap items-center gap-x-4 gap-y-1" aria-label="Legal links">
            {DOCS.map((doc) => (
              <Link
                key={doc.id}
                href={doc.href}
                aria-current={doc.id === current ? "page" : undefined}
                className="hover:text-foreground aria-[current=page]:text-foreground inline-flex min-h-11 items-center underline decoration-[var(--border)] underline-offset-[3px] transition-colors hover:decoration-current aria-[current=page]:decoration-current"
              >
                {doc.label}
              </Link>
            ))}
            <Link
              href="/"
              className="hover:text-foreground inline-flex min-h-11 items-center underline decoration-[var(--border)] underline-offset-[3px] transition-colors hover:decoration-current"
            >
              Home
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}

export function LegalSection({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="legal-section">
      <h2 className="font-serif mb-2.5 text-[21px] leading-[1.32] font-medium tracking-[-0.01em]">
        {title}
      </h2>
      <div className="space-y-3.5 text-[16px] leading-[1.68]">{children}</div>
    </section>
  );
}
