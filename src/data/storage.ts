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

export class LocalStorageStore implements KeyValueStore {
  get(key: string) { return localStorage.getItem(key); }
  set(key: string, value: string) { localStorage.setItem(key, value); }
  remove(key: string) { localStorage.removeItem(key); }
  keys() { const out: string[] = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k) out.push(k); } return out; }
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
