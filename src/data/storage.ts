// Local-first storage sits behind two small interfaces so StoryJar sync can
// plug in later without touching screens (SPEC §2, §10).
//
//   KeyValueStore  where records live on this device (localStorage in the app,
//                  a Map in unit tests). Writes are synchronous: a mark is on
//                  disk before the tap handler returns.
//   SyncAdapter    where records go next. None is installed in v1, so the app
//                  runs local-only and says "Saved on this device".

export interface KeyValueStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
  keys(): string[];
}

export class MemoryStore implements KeyValueStore {
  private m = new Map<string, string>();
  get(key: string) { return this.m.get(key) ?? null; }
  set(key: string, value: string) { this.m.set(key, value); }
  remove(key: string) { this.m.delete(key); }
  keys() { return [...this.m.keys()]; }
}

/** Fired on window whenever saving to the device starts or stops failing (storage full or blocked). */
export const STORAGE_FAILED = "spelljar:storage-failed";

export class LocalStorageStore implements KeyValueStore {
  /** Saves the device refused. They stay here, are read back as if saved, and are retried until they go in. */
  private pending = new Map<string, string>();
  private timer: ReturnType<typeof setInterval> | null = null;
  /** True while anything on screen is newer than what is on the device. */
  get failing() { return this.pending.size > 0; }
  get(key: string) { return this.pending.get(key) ?? localStorage.getItem(key); }
  set(key: string, value: string) {
    // A full device must not drop the tap or blank the app: keep going in memory, say so, and keep trying.
    const was = this.failing;
    try { localStorage.setItem(key, value); this.pending.delete(key); }
    catch { this.pending.set(key, value); }
    if (was) this.flush(); else this.told(was);
  }
  remove(key: string) { this.pending.delete(key); try { localStorage.removeItem(key); } catch { /* nothing to remove */ } }
  keys() { const out = new Set<string>(this.pending.keys()); for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k) out.add(k); } return [...out]; }
  /** Tries the refused saves again; called after every save and on a timer while any are waiting. */
  flush() {
    const was = this.failing;
    for (const [key, value] of [...this.pending]) {
      try { localStorage.setItem(key, value); this.pending.delete(key); } catch { /* still full */ }
    }
    this.told(was);
  }
  private told(was: boolean) {
    if (this.failing && !this.timer) this.timer = setInterval(() => this.flush(), 4000);
    if (!this.failing && this.timer) { clearInterval(this.timer); this.timer = null; }
    if (was !== this.failing && typeof window !== "undefined") window.dispatchEvent(new Event(STORAGE_FAILED));
  }
}

/**
 * One syncable record. `key` is stable across devices:
 *   class            the class and its settings
 *   child:<id>       one pupil (first name only)
 *   test:<id>        one test day with its groups and word lists
 *   sheet:<testId>:<childId>   one child's marks for one test (or 1:1 check)
 *   wotd:<date>      the word of the day chosen for a date
 * `value` is null for a deletion. Last write wins on `updatedAt`.
 */
export interface SyncRecord { key: string; value: unknown | null; updatedAt: string; }

export interface SyncAdapter {
  /** Send changed records. Resolves with the keys the server now holds. */
  push(records: SyncRecord[]): Promise<string[]>;
  /** Fetch records changed since the cursor. */
  pull(since: string | null): Promise<{ records: SyncRecord[]; cursor: string }>;
}

export type SyncStatus = "local" | "pending" | "synced" | "offline";
