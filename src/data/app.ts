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
  // Readable storage is used even when it is full, so a class already on the device still opens.
  try { void localStorage.length; localStorage.getItem("spelljar/probe"); return new LocalStorageStore(); }
  catch { return new MemoryStore(); } // private mode with storage blocked: still usable for the session
}

const device = deviceStore();
/** True while a save to this device is failing (storage full). */
export const saveFailing = () => device instanceof LocalStorageStore && device.failing;
export const store = new SpelljarStore(device);
// Two tabs open on one device: each picks up what the other saves, so neither overwrites the other's marks.
if (typeof window !== "undefined") {
  let queued = false;
  window.addEventListener("storage", (e) => {
    if (e.key !== null && !e.key.startsWith("spelljar/")) return;
    if (queued) return; queued = true;
    queueMicrotask(() => { queued = false; store.reload(); });
  });
}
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
