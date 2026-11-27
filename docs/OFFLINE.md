# Offline

Two different “offline” ideas. Do not mix them in UI copy or architecture.

## 1. Real-life / paper offline (V1 — D007, D056)

**What:** User reads a **physical book** (or reads outside our reader), then logs position in our app.

**Feature:** **Log reading** (manual offline log).

**Not for:** Wi‑Fi dropped inside our web reader.

## 2. App offline (later — D008, D055)

**What:** Our web/PWA works **without network**: open cached books, queue highlights/progress, sync when back online.

**V1:** **Not built.** Online-first. Clear banner if network is down (D056).

**Later blueprint:** Service Worker, IndexedDB queue, idempotent push, D050 conflicts (D055).

## PWA install (V1 — D054)

Installable icon/shell ≠ offline book reading. V1 PWA does **not** cache PDF/EPUB files for offline open.
