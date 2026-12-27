import { isPositionBehind, PROGRESS_DEBOUNCE_MS, samePlace } from "@/lib/progress";
import type { ProgressPayload, ProgressPosition, SaveStatus } from "@/lib/progress";
import {
  clearUnsavedPlace,
  isOwnPlace,
  progressVersion,
  readUnsavedPlace,
  rememberOwnPlace,
  shouldResendPlace,
  writeUnsavedPlace,
} from "./reader-unsaved-place";

export type PlaceWrite = {
  position: ProgressPosition;
  /** Save button: sets the place even when it is behind. Auto-saves only move forward (D050). */
  intentional: boolean;
  raiseFurthest: boolean;
  /** Intentional only: keep the furthest high-water mark (leaving Skim). */
  preserveFurthest: boolean;
};

export type SaveState = {
  status: SaveStatus;
  error: string | null;
  /** The saved place as this reader last heard it from the server. */
  lastSaved: ProgressPayload | null;
  /** The reader is looking around after a jump, so places on screen aren't saved (D126). */
  paused: boolean;
};

type Deps = {
  bookId: string;
  send: (write: PlaceWrite) => Promise<{ progress: ProgressPayload; skippedCurrent?: boolean }>;
  /** Current server place, checked before repeating a failed save. */
  fetchServer: () => Promise<ProgressPayload | null>;
  selfDeviceId: () => string | null;
  onSaved?: () => void;
};

type Job = PlaceWrite & {
  savedAt: number;
  base: string | null;
  failed: boolean;
  settle: Array<{ resolve: (saved: ProgressPayload | null) => void; reject: (e: unknown) => void }>;
};

const RETRY_MS = [15_000, 30_000, 60_000];

/** Worth repeating by itself: no network, timeouts, busy or failing server. Not 401 or a refusal. */
function isOutage(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status !== "number" || status === 0 || status === 408 || status === 429 || status >= 500;
}

/**
 * Saves the reading place: one request at a time, newest place wins, and an explicit Save is
 * never dropped for a later auto-save. Unconfirmed places stay in localStorage.
 */
export class PlaceSaveQueue {
  private state: SaveState = {
    status: "idle",
    error: null,
    lastSaved: null,
    paused: false,
  };
  private readonly listeners = new Set<() => void>();
  private onScreen: { position: ProgressPosition; raiseFurthest: boolean } | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private failures = 0;
  private explicit: Job | null = null;
  private auto: Job | null = null;
  private running: Promise<boolean> | null = null;
  private recordId: string | null = null;
  private attached = false;
  /** Places already sent, in case a reply was lost. */
  private readonly sent: Array<ProgressPosition> = [];
  private movedElsewhereListener: ((progress: ProgressPayload) => void) | null = null;

  constructor(private readonly deps: Deps) {}

  getState = (): SaveState => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Called when the server's place was moved by another device. Returns the unsubscribe. */
  listenForMoves = (listener: (progress: ProgressPayload) => void) => {
    this.movedElsewhereListener = listener;
    return () => {
      this.movedElsewhereListener = null;
    };
  };

  /** Flush whenever the page may go away; resend when the connection is back. */
  attach = () => {
    this.attached = true;
    const flush = () => void this.flush();
    const onVisibility = () => {
      if (document.visibilityState === "hidden" || this.hasUnsent()) {
        flush();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    window.addEventListener("online", flush);
    return () => {
      this.attached = false;
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("online", flush);
      flush();
      this.clearRetry();
    };
  };

  /**
   * Take the server's place on open and return where to start reading: an unsaved place from last
   * time if the server has nothing newer, else the server's.
   */
  open(server: ProgressPayload | null): ProgressPosition | null {
    this.set({ lastSaved: server });
    const unsaved = readUnsavedPlace(this.deps.bookId);
    if (!unsaved) {
      return server?.currentPosition ?? null;
    }
    this.recordId = unsaved.id;
    const behind =
      !unsaved.intentional &&
      server !== null &&
      !isPositionBehind(server.currentPosition, unsaved.position);
    if (behind || !shouldResendPlace(unsaved, server, this.deps.selfDeviceId())) {
      this.clearRecord();
      return server?.currentPosition ?? null;
    }
    const job: Job = { ...unsaved, base: progressVersion(server), failed: false, settle: [] };
    if (unsaved.intentional) {
      this.explicit = job;
    } else {
      this.auto = job;
    }
    void this.pump();
    return unsaved.position;
  }

  /** The place on screen changed: save it after a short pause (D022). */
  schedule(position: ProgressPosition, raiseFurthest: boolean) {
    if (this.state.paused) {
      return;
    }
    this.clearTimer();
    const saved = this.state.lastSaved;
    if (
      !this.hasUnsent() &&
      saved &&
      samePlace(position, saved.currentPosition) &&
      (!raiseFurthest || !isPositionBehind(saved.furthestPosition, position))
    ) {
      this.onScreen = null;
      if (this.state.status === "pending") {
        this.set({ status: "saved" });
      }
      return;
    }
    this.onScreen = { position, raiseFurthest };
    if (this.state.status !== "saving") {
      this.set({ status: "pending" });
    }
    this.timer = setTimeout(() => void this.flush(), PROGRESS_DEBOUNCE_MS);
  }

  /**
   * Stop auto-saving what is on screen (D126). The place read just before is sent first, so
   * nothing is left for a later flush. An explicit Save still works.
   */
  pause() {
    if (!this.state.paused) {
      void this.flush();
      this.set({ paused: true });
    }
  }

  resume() {
    if (this.state.paused) {
      this.set({ paused: false });
    }
  }

  /** Send the waiting place now. False means it could not be saved (it is kept). */
  flush(): Promise<boolean> {
    this.clearTimer();
    if (this.onScreen) {
      this.auto = this.job({ ...this.onScreen, intentional: false, preserveFurthest: false });
      this.onScreen = null;
      this.keepRecord();
    }
    return this.pump();
  }

  /** Explicit save. Null means a later save or a log replaced it. */
  saveNow(
    position: ProgressPosition,
    options?: { preserveFurthest?: boolean },
  ): Promise<ProgressPayload | null> {
    this.dropWaiting();
    const job = this.job({
      position,
      intentional: true,
      raiseFurthest: true,
      preserveFurthest: options?.preserveFurthest ?? false,
    });
    this.explicit = job;
    this.keepRecord();
    const result = new Promise<ProgressPayload | null>((resolve, reject) => {
      job.settle.push({ resolve, reject });
    });
    void this.pump();
    return result;
  }

  /** Log reading moved the place: forget anything still waiting so it can't undo the move. */
  adopt(progress: ProgressPayload) {
    this.dropWaiting();
    this.clearRecord();
    this.set({ lastSaved: progress, error: null, status: "saved" });
  }

  /** Newer server row learned elsewhere (sync poll, a log that didn't move the place). */
  noteServer(progress: ProgressPayload) {
    this.set({ lastSaved: progress });
  }

  private hasUnsent(): boolean {
    return Boolean(this.explicit || this.auto);
  }

  private job(write: PlaceWrite): Job {
    return {
      ...write,
      savedAt: Date.now(),
      base: progressVersion(this.state.lastSaved),
      failed: false,
      settle: [],
    };
  }

  private set(change: Partial<SaveState>) {
    this.state = { ...this.state, ...change };
    this.listeners.forEach((listener) => listener());
  }

  private clearTimer() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private clearRetry() {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  private dropWaiting() {
    this.clearTimer();
    this.onScreen = null;
    this.auto = null;
    this.explicit?.settle.forEach(({ resolve }) => resolve(null));
    this.explicit = null;
  }

  private clearRecord() {
    clearUnsavedPlace(this.deps.bookId, this.recordId);
    this.recordId = null;
  }

  /** One local record covers both slots: an explicit save plus any reading beyond it. */
  private keepRecord() {
    const { explicit, auto } = this;
    const newest = auto ?? explicit;
    if (!newest) {
      this.clearRecord();
      return;
    }
    const beyond =
      auto && (!explicit || (auto.raiseFurthest && isPositionBehind(explicit.position, auto.position)));
    const kept = beyond ? auto : (explicit ?? newest);
    this.recordId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    writeUnsavedPlace(this.deps.bookId, {
      id: this.recordId,
      position: kept.position,
      intentional: Boolean(explicit),
      raiseFurthest: kept.raiseFurthest,
      preserveFurthest: explicit?.preserveFurthest ?? false,
      base: (explicit ?? newest).base,
      savedAt: kept.savedAt,
    });
  }

  private pump(): Promise<boolean> {
    if (!this.running) {
      if (!this.hasUnsent()) {
        return Promise.resolve(true);
      }
      this.running = this.run();
    }
    return this.running;
  }

  private async run(): Promise<boolean> {
    this.clearRetry();
    for (;;) {
      const job = this.explicit ?? this.auto;
      if (!job) {
        this.running = null;
        return true;
      }
      this.set({ status: "saving", error: null });
      try {
        await this.sendJob(job);
      } catch (error) {
        if (!this.isWaiting(job)) {
          continue; // a newer place replaced it while it was failing
        }
        job.failed = true;
        job.settle.splice(0).forEach(({ reject }) => reject(error));
        this.set({
          status: "error",
          error: error instanceof Error ? error.message : "Couldn't save progress.",
        });
        if (this.attached && isOutage(error)) {
          const wait = RETRY_MS[Math.min(this.failures, RETRY_MS.length - 1)];
          this.failures += 1;
          this.retryTimer = setTimeout(() => void this.pump(), wait);
        }
        this.running = null;
        return false;
      }
    }
  }

  private async sendJob(job: Job) {
    if (job.failed) {
      // Time has passed since the first try: another device may have moved on.
      const server = await this.deps.fetchServer();
      if (!this.isWaiting(job)) {
        return;
      }
      if (!shouldResendPlace({ id: "", ...job }, server, this.deps.selfDeviceId())) {
        this.finish(job, server, "idle");
        return;
      }
    }
    this.sent.push(job.position);
    if (this.sent.length > 8) {
      this.sent.shift();
    }
    const { progress, skippedCurrent } = await this.deps.send({
      position: job.position,
      intentional: job.intentional,
      raiseFurthest: job.raiseFurthest,
      preserveFurthest: job.preserveFurthest,
    });
    this.failures = 0;
    if (!this.isWaiting(job)) {
      return;
    }
    const skipped = Boolean(skippedCurrent) && !job.intentional;
    // Don't claim "Saved" when the server kept the old continue-here (D050).
    this.finish(job, progress, skipped ? "idle" : "saved");
    if (!skipped) {
      rememberOwnPlace(this.deps.bookId, progress.currentPosition);
    }
    this.deps.onSaved?.();
  }

  private isWaiting(job: Job): boolean {
    return this.explicit === job || this.auto === job;
  }

  private finish(job: Job, server: ProgressPayload | null, status: SaveStatus) {
    const before = this.state.lastSaved;
    if (this.explicit === job) {
      this.explicit = null;
    } else {
      this.auto = null;
    }
    this.keepRecord();
    this.set({
      lastSaved: server ?? before,
      status: this.onScreen ? "pending" : status,
    });
    job.settle.splice(0).forEach(({ resolve }) => resolve(server));
    if (server && status === "idle" && this.movedElsewhere(job, server, before)) {
      this.movedElsewhereListener?.(server);
    }
  }

  /** Our save was turned down because the place moved, and not by this browser. */
  private movedElsewhere(
    job: Job,
    server: ProgressPayload,
    before: ProgressPayload | null,
  ): boolean {
    const place = server.currentPosition;
    return !(
      samePlace(place, before?.currentPosition) ||
      samePlace(place, job.position) ||
      this.sent.some((position) => samePlace(position, place)) ||
      isOwnPlace(this.deps.bookId, place)
    );
  }
}
