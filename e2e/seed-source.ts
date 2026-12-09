// Loaded through Vite by global-setup.ts (the app's modules import JSON, which
// Playwright's own loader does not take). Returns what the device's storage
// holds for the sample class from the designs, with next week's tests planned.
import { nextTestDate } from "../src/lib/dates";
import { suggestTests } from "../src/data/planner";
import { buildSampleBackup } from "../src/data/sample";
import { classProgress } from "../src/data/selectors";
import { MemoryStore } from "../src/data/storage";
import { SpelljarStore } from "../src/data/store";

export function sampleStorage(today: string): Record<string, string> {
  const kv = new MemoryStore();
  const store = new SpelljarStore(kv);
  store.restore(buildSampleBackup(today));
  const state = store.getState();
  const rows = classProgress(state).rows;
  const suggested = suggestTests(rows.map((r) => ({ id: r.child.id, name: r.name, progress: r.progress })), { wordsPerTest: state.klass!.wordsPerTest });
  store.createTests(nextTestDate(state.klass!.testDay, today), suggested.map((s) => ({ title: s.title, whole: s.whole, childIds: s.childIds, words: s.words })));
  return Object.fromEntries(kv.keys().map((k) => [k, kv.get(k)!]));
}
