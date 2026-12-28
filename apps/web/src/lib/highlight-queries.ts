"use client";

import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { Highlight, HighlightColor } from "@/lib/api";
import { SubmissionKeys } from "@/lib/idempotency";

/** Daily review (D123) and the page with every highlight (D125). */

export type ReviewFrequency = "normal" | "less" | "never";

/** A highlight with its book and attached notes. */
export type HighlightItem = Omit<Highlight, "updatedAt"> & {
  favourite: boolean;
  book: { id: string; title: string; author: string | null; reviewFrequency: ReviewFrequency };
  notes: Array<{ id: string; body: string }>;
};

export type ReviewCard = HighlightItem & {
  kept: boolean;
  /** Only on this screen, so Undo can bring the card back at once. The server leaves these out. */
  discarded?: boolean;
};

export type DailyReview = {
  date: string;
  hasHighlights: boolean;
  /** How many were picked today, including any discarded since. */
  pickedCount: number;
  cards: Array<ReviewCard>;
};

export type HighlightBook = {
  id: string;
  title: string;
  highlightCount: number;
  reviewFrequency: ReviewFrequency;
};

export type HighlightFilters = {
  search: string;
  color: HighlightColor | null;
  bookId: string | null;
  favourite: boolean;
};

type HighlightPage = { highlights: Array<HighlightItem>; nextCursor: string | null };
type HighlightPages = InfiniteData<HighlightPage, string | null>;

export const reviewTodayKey = ["review-today"] as const;
const highlightListKey = ["highlights"] as const;
const highlightBooksKey = ["highlight-books"] as const;
const changeKey = ["highlight-change"] as const;

/** Highlights are made and deleted in the reader, so every visit checks for changes. */
const ALWAYS_CHECK = { staleTime: 0 } as const;

export function useDailyReview() {
  return useQuery({
    queryKey: reviewTodayKey,
    queryFn: () => api<DailyReview>("/review/today"),
    ...ALWAYS_CHECK,
  });
}

export function useHighlightBooks() {
  return useQuery({
    queryKey: highlightBooksKey,
    queryFn: async () => (await api<{ books: Array<HighlightBook> }>("/highlights/books")).books,
    ...ALWAYS_CHECK,
  });
}

export function highlightListPath(filters: HighlightFilters, cursor: string | null): string {
  const params = new URLSearchParams();
  if (filters.search) {
    params.set("q", filters.search);
  }
  if (filters.color) {
    params.set("color", filters.color);
  }
  if (filters.bookId) {
    params.set("bookId", filters.bookId);
  }
  if (filters.favourite) {
    params.set("favourite", "true");
  }
  if (cursor) {
    params.set("cursor", cursor);
  }
  const query = params.toString();
  return query ? `/highlights?${query}` : "/highlights";
}

export function useHighlightList(filters: HighlightFilters) {
  return useInfiniteQuery({
    queryKey: [...highlightListKey, filters],
    queryFn: ({ pageParam, signal }) =>
      api<HighlightPage>(highlightListPath(filters, pageParam), { signal }),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    // The old rows stay on screen while new results load
    placeholderData: keepPreviousData,
    ...ALWAYS_CHECK,
  });
}

/** Opens the book at the passage: the reader looks the highlight up and jumps to it. */
export function openInBookHref(highlight: { id: string; bookId: string }): string {
  return `/read/${highlight.bookId}?highlight=${highlight.id}`;
}

// ---------- Changes, shown at once and undone if the server refuses ----------

function patchCards(client: QueryClient, change: (card: ReviewCard) => ReviewCard) {
  client.setQueryData<DailyReview>(reviewTodayKey, (review) =>
    review ? { ...review, cards: review.cards.map(change) } : review,
  );
}

function patchItems(client: QueryClient, change: (item: HighlightItem) => HighlightItem) {
  client.setQueriesData<HighlightPages>({ queryKey: highlightListKey }, (data) =>
    data
      ? {
          ...data,
          pages: data.pages.map((page) => ({ ...page, highlights: page.highlights.map(change) })),
        }
      : data,
  );
}

type CardAction = "keep" | "discard" | "restore" | "favourite" | "unfavourite";

const CARD_CHANGE: Record<CardAction, Partial<ReviewCard>> = {
  keep: { kept: true },
  discard: { discarded: true },
  restore: { discarded: false },
  favourite: { favourite: true },
  unfavourite: { favourite: false },
};
const OPPOSITE: Record<CardAction, Partial<ReviewCard>> = {
  keep: { kept: false },
  discard: CARD_CHANGE.restore,
  restore: CARD_CHANGE.discard,
  favourite: CARD_CHANGE.unfavourite,
  unfavourite: CARD_CHANGE.favourite,
};

function showCardChange(client: QueryClient, id: string, action: CardAction, change: Partial<ReviewCard>) {
  patchCards(client, (card) => (card.id === id ? { ...card, ...change } : card));
  if (action === "favourite" || action === "unfavourite") {
    const favourite = change.favourite ?? false;
    patchItems(client, (item) => (item.id === id ? { ...item, favourite } : item));
  }
}

function showFrequency(client: QueryClient, bookId: string, reviewFrequency: ReviewFrequency) {
  const change = <T extends HighlightItem>(item: T): T =>
    item.bookId === bookId ? { ...item, book: { ...item.book, reviewFrequency } } : item;
  patchCards(client, change);
  patchItems(client, change);
  client.setQueryData<Array<HighlightBook>>(highlightBooksKey, (books) =>
    books?.map((book) => (book.id === bookId ? { ...book, reviewFrequency } : book)),
  );
}

/** A refresh that is still on its way would put the old state back on screen. */
async function stopRefreshes(client: QueryClient) {
  await Promise.all(
    [reviewTodayKey, highlightListKey, highlightBooksKey].map((queryKey) =>
      client.cancelQueries({ queryKey }),
    ),
  );
}

/** After the last waiting change, ask the server again. */
function refreshWhenDone(client: QueryClient) {
  if (client.isMutating({ mutationKey: changeKey }) === 1) {
    void client.invalidateQueries({ queryKey: reviewTodayKey });
    void client.invalidateQueries({ queryKey: highlightBooksKey });
  }
}

/** Sent one after another, so quick taps arrive in order. */
const IN_ORDER = { mutationKey: changeKey, scope: { id: "highlight-change" } } as const;

export function useCardAction() {
  const client = useQueryClient();
  return useMutation({
    ...IN_ORDER,
    mutationFn: ({ id, action }: { id: string; action: CardAction }) =>
      new SubmissionKeys().send(action, (idempotencyKey) =>
        api(`/highlights/${id}/review`, { method: "POST", body: { action }, idempotencyKey }),
      ),
    onMutate: ({ id, action }) => {
      showCardChange(client, id, action, CARD_CHANGE[action]);
      return stopRefreshes(client);
    },
    onError: (error, { id, action }) => {
      showCardChange(client, id, action, OPPOSITE[action]);
      toast.error(error.message);
    },
    onSettled: () => refreshWhenDone(client),
  });
}

export function useReviewFrequency() {
  const client = useQueryClient();
  return useMutation({
    ...IN_ORDER,
    mutationFn: ({ bookId, frequency }: FrequencyChange) =>
      new SubmissionKeys().send(frequency, (idempotencyKey) =>
        api(`/books/${bookId}/review-frequency`, {
          method: "PUT",
          body: { frequency },
          idempotencyKey,
        }),
      ),
    onMutate: ({ bookId, frequency }) => {
      showFrequency(client, bookId, frequency);
      return stopRefreshes(client);
    },
    onError: (error, { bookId, previous }) => {
      showFrequency(client, bookId, previous);
      toast.error(error.message);
    },
    onSettled: () => refreshWhenDone(client),
  });
}

export type FrequencyChange = {
  bookId: string;
  frequency: ReviewFrequency;
  previous: ReviewFrequency;
};

/** Cards still to go through today, in the server's order. */
export function waitingCards(review: DailyReview): Array<ReviewCard> {
  return review.cards.filter(
    (card) => !card.kept && !card.discarded && card.book.reviewFrequency !== "never",
  );
}
