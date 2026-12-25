"use client";

import { useCallback, useEffect, useState } from "react";
import { ReaderErrorPage, ReaderLoadingPage } from "@/components/reader/reader-state-pages";
import { ReaderPlaceStore } from "@/components/reader/reader-place-store";
import { ReaderWorkspace } from "@/components/reader/reader-workspace";
import { useOpenBook } from "@/hooks/use-open-book";
import { useProgressSaver } from "@/hooks/use-progress-saver";
import "./reader.css";

/**
 * Next keeps a closed reader mounted but hidden (cacheComponents). A new key on every close
 * drops the old book, its bytes and its engine; coming back opens it fresh.
 */
export function ReaderShell({ bookId }: { bookId: string }) {
  const [opening, setOpening] = useState(0);
  const reopen = useCallback(() => setOpening((count) => count + 1), []);
  useEffect(() => reopen, [reopen]);
  return <OpenReader key={`${bookId}:${opening}`} bookId={bookId} onReopen={reopen} />;
}

function OpenReader({ bookId, onReopen }: { bookId: string; onReopen: () => void }) {
  const [place] = useState(() => new ReaderPlaceStore());
  // Declared before the loader: on leaving, the place is saved first, then downloads stop.
  const saver = useProgressSaver(bookId);
  const { load, cancel, fail } = useOpenBook(bookId, saver.queue, place);

  const onEngineError = useCallback((message: string) => fail(new Error(message)), [fail]);

  if (load.phase === "error") {
    return <ReaderErrorPage bookId={bookId} load={load} onRetry={onReopen} />;
  }
  if (load.phase === "loading") {
    return <ReaderLoadingPage load={load} onCancel={cancel} />;
  }
  return (
    <ReaderWorkspace opened={load.opened} saver={saver} place={place} onError={onEngineError} />
  );
}
