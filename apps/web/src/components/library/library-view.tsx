"use client";

import { useState } from "react";
import { RefreshCw, Upload } from "lucide-react";
import { BookGrid } from "@/components/library/book-grid";
import { UploadDialog } from "@/components/library/upload-dialog";
import { UsageMeter } from "@/components/library/usage-meter";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useBooks, useMe } from "@/lib/queries";

export function LibraryView() {
  const me = useMe();
  const books = useBooks();
  const [uploadOpen, setUploadOpen] = useState(false);

  const verified = me.data?.user.emailVerified ?? true;
  const uploadsEnabled = me.data?.library.uploadsEnabled ?? true;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-[28px] leading-tight font-medium">Library</h1>
          {me.data ? (
            <p className="text-muted-foreground mt-1.5">
              {me.data.library.bookCount === 1 ? "1 book" : `${me.data.library.bookCount} books`}
            </p>
          ) : (
            <Skeleton className="mt-2.5 h-4 w-20" />
          )}
        </div>
        <div className="flex items-center gap-4">
          {me.data ? (
            <UsageMeter used={me.data.library.usedBytes} quota={me.data.library.quotaBytes} />
          ) : null}
          <Button
            onClick={() => setUploadOpen(true)}
            disabled={!me.data || !verified || !uploadsEnabled}
          >
            <Upload /> Upload book
          </Button>
        </div>
      </div>

      {me.data && !verified ? (
        <p className="text-muted-foreground mt-8 text-sm">
          Sign in again with a Google-verified email to upload books.
        </p>
      ) : null}
      {me.data && verified && !uploadsEnabled ? (
        <p className="bg-card text-muted-foreground mt-8 rounded-md border px-4 py-3 text-sm">
          Uploads are switched off until file storage is set up on the server (S3 settings in the
          API&apos;s .env).
        </p>
      ) : null}

      <div className="mt-10">
        {books.isPending ? (
          <GridSkeleton />
        ) : books.isError ? (
          <div className="bg-card rounded-md border px-5 py-6">
            <p className="font-medium">Your library didn&apos;t load.</p>
            <p className="text-muted-foreground mt-1 text-sm">{books.error.message}</p>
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
