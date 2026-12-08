"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { RefreshCw, Upload } from "lucide-react";
import { toast } from "sonner";
import { BookGrid } from "@/components/library/book-grid";
import { UploadDialog } from "@/components/library/upload-dialog";
import { UsageMeter } from "@/components/library/usage-meter";
import { VerifyEmailNotice } from "@/components/library/verify-email-notice";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { queryKeys, useBooks, useMe } from "@/lib/queries";
import { authClient } from "@/lib/auth-client";

export function LibraryView() {
  const me = useMe();
  const books = useBooks();
  const [uploadOpen, setUploadOpen] = useState(false);
  useLandingNotices();

  const verified = me.data?.user.emailVerified ?? true;
  const uploadsEnabled = me.data?.library.uploadsEnabled ?? true;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-[28px] leading-tight font-medium">Library</h1>
          {me.data ? (
            <p className="mt-1.5 text-muted-foreground">
              {me.data.library.bookCount === 1 ? "1 book" : `${me.data.library.bookCount} books`}
            </p>
          ) : (
            <Skeleton className="mt-2.5 h-4 w-20" />
          )}
        </div>
        <div className="flex items-center gap-4">
          {me.data ? <UsageMeter used={me.data.library.usedBytes} quota={me.data.library.quotaBytes} /> : null}
          <Button onClick={() => setUploadOpen(true)} disabled={!me.data || !verified || !uploadsEnabled}>
            <Upload /> Upload book
          </Button>
        </div>
      </div>

      {me.data && !verified ? <VerifyEmailNotice email={me.data.user.email} className="mt-8" /> : null}
      {me.data && verified && !uploadsEnabled ? (
        <p className="mt-8 rounded-md border bg-card px-4 py-3 text-sm text-muted-foreground">
          Uploads are switched off until file storage is set up on the server (S3 settings in the API&apos;s
          .env).
        </p>
      ) : null}

      <div className="mt-10">
        {books.isPending ? (
          <GridSkeleton />
        ) : books.isError ? (
          <div className="rounded-md border bg-card px-5 py-6">
            <p className="font-medium">Your library didn&apos;t load.</p>
            <p className="mt-1 text-sm text-muted-foreground">{books.error.message}</p>
            <Button variant="outline" size="sm" className="mt-4" onClick={() => books.refetch()}>
              <RefreshCw /> Try again
            </Button>
          </div>
        ) : (
          <BookGrid
            books={books.data}
            onUpload={() => setUploadOpen(true)}
            canUpload={Boolean(me.data && verified && uploadsEnabled)}
          />
        )}
      </div>

      {me.data ? (
        <UploadDialog open={uploadOpen} onOpenChange={setUploadOpen} library={me.data.library} />
      ) : null}
    </div>
  );
}

/** Toasts for ?verified=1 (email confirmed), ?welcome=1 (just signed up), ?error=… (bad link). */
function useLandingNotices() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) {return;}
    const verified = params.get("verified");
    const welcome = params.get("welcome");
    const error = params.get("error");
    if (!verified && !welcome && !error) {return;}
    handled.current = true;

    if (error) {
      toast.error("That confirmation link has expired or was already used. Send a new one below.");
    } else if (verified) {
      toast.success("Email confirmed. You can upload books now.");
      void authClient.getSession({ query: { disableCookieCache: true } });
      void queryClient.invalidateQueries({ queryKey: queryKeys.me });
    } else if (welcome) {
      toast.success("Your library is ready. Check your email to confirm your address.");
    }
    router.replace(pathname);
  }, [params, router, pathname, queryClient]);
}

function GridSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i}>
          <Skeleton className="aspect-[2/3] w-full" />
          <Skeleton className="mt-3 h-4 w-3/4" />
        </div>
      ))}
    </div>
  );
}
