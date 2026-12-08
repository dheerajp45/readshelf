import type { Metadata } from "next";
import { Brand } from "@/components/brand";
import { PublicShowcase } from "@/components/showcase/public-showcase";

type Props = { params: Promise<{ username: string }> };

/** Dynamic username; skip Next.js instant-nav prerender (same as library/settings). */
export const instant = false;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  return { title: `@${username} · Readshelf` };
}

/** Public showcase — no auth gate (not in proxy matcher). */
export default async function PublicShowcasePage({ params }: Props) {
  const { username } = await params;
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-5">
        <Brand />
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-6 pb-16">
        <PublicShowcase username={username} />
      </main>
    </div>
  );
}
