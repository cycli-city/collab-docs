import type { DocContent } from "@/lib/editor/content";
import type { ConflictDetails } from "@/lib/server/documents";

/**
 * Autosave as a small state machine, independent of React so it can be tested with fake
 * timers. Rules:
 * - Edits are saved after a short pause, never more than one request at a time.
 * - Edits made while a save is in flight are saved right after it, from the new revision.
 * - A conflict stops saving until the person chooses; nothing is overwritten automatically.
 * - Network and server errors retry with backoff. Errors a retry can't fix (no access, too
 *   large) stop and say so; the edits stay in the editor.
 */
export type SaveResult =
  | { ok: true; revision: number; updatedAt: string }
  | { ok: false; kind: "conflict"; message: string; details: ConflictDetails }
  | { ok: false; kind: "retryable"; message: string }
  | { ok: false; kind: "fatal"; message: string };

export type SaveStatus = "saved" | "pending" | "saving" | "retrying" | "conflict" | "failed";

export type AutosaveState = {
  status: SaveStatus;
  revision: number;
  lastSavedAt: string | null;
  message: string | null;
  conflict: ConflictDetails | null;
};

export type SaveFn = (content: DocContent, baseRevision: number) => Promise<SaveResult>;

type Timers = { set: (fn: () => void, ms: number) => unknown; clear: (handle: unknown) => void };

const defaultTimers: Timers = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export const SAVE_DELAY_MS = 700;
const RETRY_DELAYS_MS = [1_000, 2_000, 5_000, 10_000, 20_000];

export class Autosave {
  private state: AutosaveState;
  private pending: DocContent | null = null;
  private inFlight: Promise<void> | null = null;
  private timer: unknown = null;
  private attempt = 0;
  private disposed = false;
  private readonly listeners = new Set<(state: AutosaveState) => void>();

  constructor(
    private readonly save: SaveFn,
    options: { revision: number; lastSavedAt?: string | null },
    private readonly timers: Timers = defaultTimers,
    private readonly delayMs = SAVE_DELAY_MS,
  ) {
    this.state = {
      status: "saved",
      revision: options.revision,
      lastSavedAt: options.lastSavedAt ?? null,
      message: null,
      conflict: null,
    };
  }

  get snapshot(): AutosaveState {
    return this.state;
  }

  /** True when the editor holds edits the server doesn't have yet. */
  get hasUnsavedChanges(): boolean {
    return this.pending !== null || this.state.status === "saving" || this.state.status === "conflict";
  }

  subscribe(listener: (state: AutosaveState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Called on every edit with the whole document. */
  change(content: DocContent): void {
    this.pending = content;
    if (this.state.status === "conflict" || this.state.status === "failed") return;
    if (this.state.status !== "saving" && this.state.status !== "retrying") this.set({ status: "pending" });
    if (this.state.status !== "retrying") this.schedule(this.delayMs);
  }

  /** Saves now (Ctrl+S, leaving the page). Resolves once nothing is waiting. */
  async flush(): Promise<void> {
    if (this.state.status === "conflict" || this.state.status === "failed") return;
    this.cancelTimer();
    // One attempt per flush once a save has failed; after that the backoff timer takes over,
    // so flushing while offline never turns into a tight loop of requests.
    let failedOnce = this.state.status === "retrying";
    let attemptedSinceFailure = false;
    while (!this.disposed) {
      if (this.inFlight) {
        await this.inFlight;
        continue;
      }
      const status = this.currentStatus(); // re-read: the await above may have changed it
      if (!this.pending || status === "conflict" || status === "failed") break;
      if (failedOnce && attemptedSinceFailure) break;
      if (failedOnce) attemptedSinceFailure = true;
      await this.run();
      if (this.currentStatus() === "retrying" && !failedOnce) {
        failedOnce = true;
        attemptedSinceFailure = true;
      }
    }
  }

  /** Conflict choice: keep my content, saving it over theirs (theirs stays in version history). */
  keepMine(): void {
    const conflict = this.state.conflict;
    if (!conflict) return;
    this.set({ status: "pending", revision: conflict.revision, conflict: null, message: null });
    this.schedule(0);
  }

  /** Conflict choice, or a reload of someone else's changes: the editor now shows `revision`. */
  acceptServer(revision: number, savedAt: string | null = this.state.lastSavedAt): void {
    this.cancelTimer();
    this.pending = null;
    this.attempt = 0;
    this.set({ status: "saved", revision, lastSavedAt: savedAt, conflict: null, message: null });
  }

  /** After a fatal error the person can try again, e.g. once they've regained access. */
  retry(): void {
    if (this.state.status !== "failed") return;
    this.attempt = 0;
    this.set({ status: "pending", message: null });
    this.schedule(0);
  }

  dispose(): void {
    this.disposed = true;
    this.cancelTimer();
    this.listeners.clear();
  }

  private currentStatus(): SaveStatus {
    return this.state.status;
  }

  private schedule(ms: number): void {
    this.cancelTimer();
    this.timer = this.timers.set(() => {
      this.timer = null;
      void this.run();
    }, ms);
  }

  private cancelTimer(): void {
    if (this.timer !== null) this.timers.clear(this.timer);
    this.timer = null;
  }

  private run(): Promise<void> {
    if (this.inFlight || !this.pending || this.disposed) return this.inFlight ?? Promise.resolve();
    const content = this.pending;
    this.pending = null;
    this.set({ status: "saving" });
    this.inFlight = this.save(content, this.state.revision)
      .catch((error: unknown): SaveResult => ({
        ok: false,
        kind: "retryable",
        message: error instanceof Error ? error.message : "Couldn't reach Margin.",
      }))
      .then((result) => this.settle(content, result))
      .finally(() => {
        this.inFlight = null;
      });
    return this.inFlight;
  }

  private settle(content: DocContent, result: SaveResult): void {
    if (this.disposed) return;
    if (result.ok) {
      this.attempt = 0;
      const more = this.pending !== null;
      this.set({
        status: more ? "pending" : "saved",
        revision: result.revision,
        lastSavedAt: result.updatedAt,
        message: null,
      });
      if (more) this.schedule(0);
      return;
    }
    // Whatever failed, the unsaved content is still the newest thing the person wrote.
    this.pending ??= content;
    if (result.kind === "conflict") {
      this.cancelTimer();
      this.set({ status: "conflict", conflict: result.details, message: result.message });
    } else if (result.kind === "fatal") {
      this.cancelTimer();
      this.set({ status: "failed", message: result.message });
    } else {
      const delay = RETRY_DELAYS_MS[Math.min(this.attempt, RETRY_DELAYS_MS.length - 1)]!;
      this.attempt += 1;
      this.set({ status: "retrying", message: result.message });
      this.schedule(delay);
    }
  }

  private set(patch: Partial<AutosaveState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener(this.state);
  }
}
