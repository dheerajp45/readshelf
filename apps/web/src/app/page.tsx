import Link from "next/link";
import { Brand } from "@/components/brand";
import { BookCover } from "@/components/library/book-cover";
import { Button } from "@/components/ui/button";

// Public-domain titles for the shelf preview (catalog browse deferred past M6 showcase).
// Short words on purpose: these covers are small, and long words would have to wrap mid-word.
const SHELF = [
  { id: "emma", title: "Emma", author: "Jane Austen", format: "epub" as const },
  { id: "dracula", title: "Dracula", author: "Bram Stoker", format: "pdf" as const },
  { id: "walden", title: "Walden", author: "Henry David Thoreau", format: "epub" as const },
  { id: "time-machine", title: "The Time Machine", author: "H. G. Wells", format: "pdf" as const },
  { id: "little-women", title: "Little Women", author: "Louisa May Alcott", format: "epub" as const },
];

export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
        <Brand />
        <nav className="flex items-center gap-1">
          <Button variant="ghost" asChild>
            <Link href="/sign-in">Sign in</Link>
          </Button>
        </nav>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-14 px-6 pt-8 pb-20 lg:grid-cols-[1.05fr_1fr] lg:gap-20 lg:pt-4">
        <section className="max-w-xl">
          <h1 className="font-serif text-4xl leading-[1.12] font-medium text-balance sm:text-5xl">
            Your PDFs and EPUBs, on one quiet shelf.
          </h1>
          <p className="mt-6 text-lg leading-relaxed text-muted-foreground">
            Upload the books you own, read them in the browser, and keep your place, highlights and notes in
            step across your devices.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Button size="lg" className="h-10 px-4 text-[15px]" asChild>
              <Link href="/sign-up">Start your Readshelf</Link>
            </Button>
            <Button size="lg" variant="outline" className="h-10 px-4 text-[15px]" asChild>
              <Link href="/sign-in">Sign in</Link>
            </Button>
          </div>

          <dl className="mt-12 grid max-w-md grid-cols-3 gap-6 border-t pt-6 text-sm">
            <div>
              <dt className="text-muted-foreground">Formats</dt>
              <dd className="mt-1 font-medium">PDF and EPUB</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Per file</dt>
              <dd className="mt-1 font-medium">Up to 50 MB</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Storage</dt>
              <dd className="mt-1 font-medium">250 MB, private</dd>
            </div>
          </dl>
        </section>

        <section aria-label="Example bookshelf" className="relative">
          <div className="rounded-lg border bg-card p-6 sm:p-8">
            <div className="flex items-baseline justify-between">
              <p className="font-serif text-lg">Library</p>
              <p className="text-sm text-muted-foreground">5 books</p>
            </div>
            <div className="mt-6 grid grid-cols-3 gap-4 sm:grid-cols-5 lg:grid-cols-3 xl:grid-cols-5">
              {SHELF.map((book, i) => (
                <div key={book.id} className={i > 2 ? "hidden sm:block lg:hidden xl:block" : undefined}>
                  <BookCover seed={book.id} title={book.title} author={book.author} format={book.format} size="sm" />
                </div>
              ))}
            </div>
            <div className="mt-6 border-t pt-5">
              <div className="flex items-center justify-between text-sm">
                <span>Emma</span>
                <span className="text-muted-foreground">Chapter 12 · 18%</span>
              </div>
              <div className="mt-2 h-1 rounded-full bg-muted">
                <div className="h-full w-[18%] rounded-full bg-primary" />
              </div>
            </div>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            Uploaded books stay private to your account. Nothing is shared.
          </p>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-5 text-sm text-muted-foreground">
          <p>Readshelf — a private reading library.</p>
          <nav className="flex gap-5">
            <Link className="hover:text-foreground" href="/terms">
              Terms
            </Link>
            <Link className="hover:text-foreground" href="/privacy">
              Privacy
            </Link>
            <Link className="hover:text-foreground" href="/report">
              Report
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
