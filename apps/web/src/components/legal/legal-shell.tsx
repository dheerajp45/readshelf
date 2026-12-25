import Link from "next/link";
import { Brand } from "@/components/brand";
import { LegalToc } from "@/components/legal/legal-toc";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import "./legal-shell.css";

export type LegalDoc = "terms" | "privacy" | "report";

export type LegalSectionLink = {
  id: string;
  title: string;
};

const DOCS: ReadonlyArray<{ id: LegalDoc; href: string; label: string; footerLabel: string }> = [
  { id: "terms", href: "/terms", label: "Terms of use", footerLabel: "Terms" },
  { id: "privacy", href: "/privacy", label: "Privacy", footerLabel: "Privacy" },
  { id: "report", href: "/report", label: "Report content", footerLabel: "Report content" },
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
    <div className="flex min-h-dvh flex-col bg-r5-bg text-r5-fg">
      <header className="border-b border-r5-border bg-r5-surface">
        <div className="mx-auto flex h-[72px] w-full max-w-[1200px] items-center justify-between gap-2 px-4 sm:px-10">
          <Brand className="min-h-11 shrink-0" />
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeToggle className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9" />
            <Button
              variant="ghost"
              size="md"
              asChild
              className="min-h-11 px-2 text-[13px] sm:min-h-9 sm:px-3.5 sm:text-[14px]"
            >
              <Link href="/sign-in">Sign in</Link>
            </Button>
            <Button
              variant="secondary"
              size="md"
              asChild
              className="min-h-11 px-2.5 text-[13px] sm:min-h-9 sm:px-3.5 sm:text-[14px]"
            >
              <Link href="/sign-up">Start your shelf</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[920px] flex-1 px-4 pt-8 pb-24 sm:px-6 lg:px-0">
        <nav className="legal-doc-nav" aria-label="Legal documents">
          {DOCS.map((doc) => (
            <Link
              key={doc.id}
              href={doc.href}
              aria-current={doc.id === current ? "page" : undefined}
              className="legal-doc-tab focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none"
            >
              {doc.label}
            </Link>
          ))}
        </nav>

        <div className="legal-layout">
          <aside className="legal-rail" aria-label="On this page">
            <p className="mb-3 text-[13px] font-medium text-r5-fg">On this page</p>
            <LegalToc sections={sections} />
          </aside>

          <article className="legal-article">
            <header className="mb-10 border-b border-r5-border pb-6">
              <h1 className="font-serif text-[32px] leading-[1.12] font-medium tracking-[-0.02em] text-r5-fg sm:text-[40px]">
                {title}
              </h1>
              <p className="mt-3 text-[16px] leading-[1.55] text-r5-fg-muted">{subtitle}</p>
            </header>
            {children}
          </article>
        </div>
      </main>

      <footer className="mt-auto border-t border-r5-border bg-r5-surface">
        <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-3 px-4 py-5 text-[13px] text-r5-fg-muted sm:px-10">
          <span>Readshelf · A private reading library.</span>
          <nav className="flex flex-wrap items-center gap-x-5 gap-y-1" aria-label="Legal links">
            {DOCS.map((doc) => (
              <Link
                key={doc.id}
                href={doc.href}
                aria-current={doc.id === current ? "page" : undefined}
                className="inline-flex min-h-11 min-w-11 items-center rounded-r5-sm underline decoration-r5-border-strong underline-offset-4 transition-colors duration-150 hover:text-r5-fg hover:decoration-r5-fg focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none aria-[current=page]:text-r5-fg aria-[current=page]:decoration-r5-fg sm:min-h-9"
              >
                {doc.footerLabel}
              </Link>
            ))}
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
      <h2 className="mb-3 font-serif text-[20px] leading-[1.3] font-medium tracking-[-0.01em] text-r5-fg">
        {title}
      </h2>
      <div className="space-y-3.5 text-[16px] leading-[1.7] text-r5-fg">{children}</div>
    </section>
  );
}
