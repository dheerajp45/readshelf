import Link from "next/link";
import { Brand } from "@/components/brand";

/** Shared chrome for public legal pages. */
export function LegalShell({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-2xl px-6 py-10">
      <Brand />
      <article className="mt-12">
        <h1 className="font-serif text-[32px] leading-tight font-medium">{title}</h1>
        <div className="mt-10 grid gap-8 leading-relaxed">{children}</div>
        <nav className="mt-14 flex flex-wrap gap-5 border-t pt-6 text-sm text-muted-foreground">
          <Link className="hover:text-foreground" href="/terms">
            Terms
          </Link>
          <Link className="hover:text-foreground" href="/privacy">
            Privacy
          </Link>
          <Link className="hover:text-foreground" href="/report">
            Report content
          </Link>
          <Link className="hover:text-foreground" href="/">
            Home
          </Link>
        </nav>
      </article>
    </div>
  );
}

export function LegalSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="font-serif text-xl font-medium">{title}</h2>
      <div className="mt-2 text-muted-foreground">{children}</div>
    </section>
  );
}
