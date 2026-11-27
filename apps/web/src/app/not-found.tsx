import Link from "next/link";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-6 py-10">
      <Brand />
      <div className="my-auto">
        <p className="text-sm text-muted-foreground">404</p>
        <h1 className="mt-2 font-serif text-[32px] leading-tight font-medium">This page isn&apos;t on the shelf.</h1>
        <p className="mt-3 text-muted-foreground">The link may be old, or the page was moved.</p>
        <Button className="mt-8" asChild>
          <Link href="/library">Go to your library</Link>
        </Button>
      </div>
    </div>
  );
}
