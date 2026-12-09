// The one store the app uses, and the React hooks that read it.
import { useSyncExternalStore } from "react";
import { todayISO, nextTestDate } from "../lib/dates";
import { suggestTests } from "./planner";
import { buildSampleBackup } from "./sample";
import { classProgress, type ClassProgress } from "./selectors";
import { SpelljarStore, type AppState } from "./store";
import { appSync } from "./sync";
import { LocalStorageStore, MemoryStore, type KeyValueStore } from "./storage";

function deviceStore(): KeyValueStore {
  try { const k = "spelljar/probe"; localStorage.setItem(k, "1"); localStorage.removeItem(k); return new LocalStorageStore(); }
  catch { return new MemoryStore(); } // private mode with storage blocked: still usable for the session
}

export const store = new SpelljarStore(deviceStore());
/** Sign-in and sync with the teacher's StoryJar account. Does nothing off StoryJar (local development, tests). */
export const sync = appSync(store);

export function useAppState(): AppState { return useSyncExternalStore(store.subscribe, store.getState, store.getState); }
export function useClassProgress(): ClassProgress { return classProgress(useAppState()); }

/** Loads the illustrative class from the designs, with next week's tests planned. Replaces what is on the device. */
export function loadSampleClass(target: SpelljarStore = store, today: string = todayISO(), planNext = true) {
  target.restore(buildSampleBackup(today));
  if (!planNext) return;
  const state = target.getState();
  const rows = classProgress(state).rows;
  const suggested = suggestTests(rows.map((r) => ({ id: r.child.id, name: r.name, progress: r.progress })), { wordsPerTest: state.klass!.wordsPerTest });
  target.createTests(nextTestDate(state.klass!.testDay, today), suggested.map((s) => ({ title: s.title, whole: s.whole, childIds: s.childIds, words: s.words })));
}
