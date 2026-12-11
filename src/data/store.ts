// The app's single store. Every change is written to the device first
// (synchronously), then the key is added to a "dirty" list for a SyncAdapter to
// send when one is installed. Offline never loses a mark.
import type { Child, ClassInfo, MarkSheet, Result, Test, TestGroup, WordOfDay } from "./types";
import type { KeyValueStore, SyncAdapter, SyncRecord, SyncStatus } from "./storage";

const NS = "spelljar/v1/";
const K = { klass: NS + "class", children: NS + "children", tests: NS + "tests", wotd: NS + "wotd", dirty: NS + "dirty", cursor: NS + "cursor", sheet: NS + "sheet/" };

export interface AppState {
  klass: ClassInfo | null;
  children: Child[];
  tests: Test[];
  /** key: `${testId}|${childId}` */
  sheets: ReadonlyMap<string, MarkSheet>;
  wordOfDay: WordOfDay[];
  sync: { status: SyncStatus; pending: number };
}

export function sheetKey(testId: string, childId: string): string { return `${testId}|${childId}`; }
export function checkTestId(date: string): string { return `check-${date}`; }
export function isCheckId(testId: string): boolean { return testId.startsWith("check-"); }

let seq = 0;
export function newId(prefix: string): string {
  const rnd = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}${(seq++).toString(36)}${rnd}`;
}

function parse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try { return JSON.parse(raw) as T; } catch { return fallback; }
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
/** A class record with every setting present. Missing ones (an older record) take the defaults; nothing saved is changed. */
export function saneClass(k: unknown): ClassInfo | null {
  if (!isObj(k) || typeof k.name !== "string") return null;
  const c = k as Partial<ClassInfo>;
  const moveUp = isObj(c.moveUp) && typeof c.moveUp.kind === "string" ? c.moveUp as ClassInfo["moveUp"] : { kind: "allTen" as const };
  const full = typeof c.testDay === "string" && [10, 20, 30, 40].includes(c.wordsPerTest as number) && [1, 2, 3, 4].includes(c.secureAfter as number)
    && typeof c.theme === "string" && typeof c.reduceMotion === "boolean" && moveUp === c.moveUp && typeof c.id === "string" && typeof c.yearGroup === "string";
  if (full) return k as unknown as ClassInfo;
  return {
    id: typeof c.id === "string" ? c.id : "class", name: c.name!, yearGroup: typeof c.yearGroup === "string" ? c.yearGroup : "",
    testDay: typeof c.testDay === "string" ? c.testDay : "Thursday", wordsPerTest: [10, 20, 30, 40].includes(c.wordsPerTest as number) ? c.wordsPerTest! : 20,
    secureAfter: [1, 2, 3, 4].includes(c.secureAfter as number) ? c.secureAfter! : 2, theme: typeof c.theme === "string" ? c.theme : "light",
    reduceMotion: c.reduceMotion === true, ...(c.handwriting === "joined" || c.handwriting === "print" ? { handwriting: c.handwriting } : {}), moveUp, createdAt: typeof c.createdAt === "string" ? c.createdAt : "",
  };
}
function saneChildren(v: unknown): Child[] {
  return Array.isArray(v) ? v.filter((c): c is Child => isObj(c) && typeof c.id === "string" && typeof c.firstName === "string") : [];
}
function saneTests(v: unknown): Test[] {
  if (!Array.isArray(v)) return [];
  return v.filter((t) => isObj(t) && typeof t.id === "string" && typeof t.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(t.date) && Array.isArray(t.groups)).map((t) => {
    const groups = (t.groups as unknown[]).filter((g) => isObj(g) && typeof g.id === "string" && Array.isArray(g.childIds) && isObj(g.words));
    return Array.isArray(t.absent) && groups.length === t.groups.length ? t as Test : { ...t, absent: Array.isArray(t.absent) ? t.absent : [], groups } as Test;
  }).filter((t) => t.groups.length > 0); // a test with no readable group cannot be shown, printed or marked
}
function saneSheet(v: unknown): MarkSheet | null {
  return isObj(v) && typeof v.childId === "string" && typeof v.testId === "string" && typeof v.date === "string" && isObj(v.words) ? v as unknown as MarkSheet : null;
}

export interface NewClass { name: string; yearGroup: string; firstNames: string[]; }
export interface NewGroup { title: string; whole: boolean; childIds: string[]; words: Record<string, string[]>; }

export class SpelljarStore {
  private state: AppState;
  private listeners = new Set<() => void>();
  private dirty: Set<string>;
  private adapter: SyncAdapter | null = null;
  private now: () => Date;

  constructor(private kv: KeyValueStore, now: () => Date = () => new Date()) {
    this.now = now;
    const sheets = new Map<string, MarkSheet>();
    for (const key of kv.keys()) {
      if (!key.startsWith(K.sheet)) continue;
      const sh = saneSheet(parse<unknown>(kv.get(key), null));
      if (sh) sheets.set(sheetKey(sh.testId, sh.childId), sh);
    }
    const dirty = parse<unknown>(kv.get(K.dirty), []);
    this.dirty = new Set(Array.isArray(dirty) ? dirty.filter((k): k is string => typeof k === "string") : []);
    this.state = {
      klass: saneClass(parse<unknown>(kv.get(K.klass), null)),
      children: saneChildren(parse<unknown>(kv.get(K.children), [])),
      tests: saneTests(parse<unknown>(kv.get(K.tests), [])),
      sheets,
      wordOfDay: ((w) => (Array.isArray(w) ? w.filter(isObj) as unknown as WordOfDay[] : []))(parse<unknown>(kv.get(K.wotd), [])),
      sync: { status: "local", pending: this.dirty.size },
    };
  }

  /** Reads the device again: another tab of Spelljar has saved something, so this one must not overwrite it. */
  reload() {
    const fresh = new SpelljarStore(this.kv, this.now);
    this.dirty = fresh.dirty;
    this.state = { ...fresh.state, sync: { ...this.state.sync, pending: this.dirty.size } };
    for (const fn of this.listeners) fn();
  }

  // ---- reading -----------------------------------------------------------
  getState = (): AppState => this.state;
  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => this.listeners.delete(fn); };
  private stamp(): string { return this.now().toISOString(); }
  private today(): string { const d = this.now(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }

  private commit(patch: Partial<AppState>, dirtyKeys: string[]) {
    for (const k of dirtyKeys) this.dirty.add(k);
    if (dirtyKeys.length) this.kv.set(K.dirty, JSON.stringify([...this.dirty]));
    // Whatever arrives (a restored download, a record from the account) is held to the same shape as on load.
    if (patch.klass !== undefined) patch = { ...patch, klass: saneClass(patch.klass) };
    if (patch.children) patch = { ...patch, children: saneChildren(patch.children) };
    if (patch.tests) patch = { ...patch, tests: saneTests(patch.tests) };
    this.state = { ...this.state, ...patch, sync: { status: !this.adapter ? "local" : this.dirty.size ? "pending" : "synced", pending: this.dirty.size } };
    for (const fn of this.listeners) fn();
    if (this.adapter && dirtyKeys.length) void this.flush();
  }

  // ---- class and pupils --------------------------------------------------
  createClass(input: NewClass): ClassInfo {
    const at = this.stamp();
    const klass: ClassInfo = {
      id: newId("class"), name: input.name.trim() || "My class", yearGroup: input.yearGroup.trim(),
      testDay: "Thursday", wordsPerTest: 20, secureAfter: 2, theme: this.state.klass?.theme ?? "light", reduceMotion: false,
      moveUp: { kind: "allTen" }, createdAt: at,
    };
    const children = cleanNames(input.firstNames).map<Child>((firstName) => ({ id: newId("child"), firstName, classId: klass.id, createdAt: at }));
    this.kv.set(K.klass, JSON.stringify(klass));
    this.kv.set(K.children, JSON.stringify(children));
    this.commit({ klass, children }, ["class", ...children.map((c) => `child:${c.id}`)]);
    return klass;
  }

  updateClass(patch: Partial<Omit<ClassInfo, "id" | "createdAt">>) {
    if (!this.state.klass) return;
    const klass = { ...this.state.klass, ...patch };
    this.kv.set(K.klass, JSON.stringify(klass));
    this.commit({ klass }, ["class"]);
  }

  addChildren(firstNames: string[]): Child[] {
    const klass = this.state.klass; if (!klass) return [];
    const at = this.stamp();
    const added = cleanNames(firstNames).map<Child>((firstName) => ({ id: newId("child"), firstName, classId: klass.id, createdAt: at }));
    const children = [...this.state.children, ...added];
    this.kv.set(K.children, JSON.stringify(children));
    this.commit({ children }, added.map((c) => `child:${c.id}`));
    return added;
  }

  renameChild(childId: string, firstName: string) {
    const name = firstName.trim(); if (!name) return;
    const children = this.state.children.map((c) => (c.id === childId ? { ...c, firstName: name } : c));
    this.kv.set(K.children, JSON.stringify(children));
    this.commit({ children }, [`child:${childId}`]);
  }

  /** Removes a pupil and every mark they have. */
  removeChild(childId: string) {
    const children = this.state.children.filter((c) => c.id !== childId);
    const sheets = new Map(this.state.sheets); const dirty = [`child:${childId}`];
    for (const [key, sh] of sheets) if (sh.childId === childId) { sheets.delete(key); this.kv.remove(K.sheet + sh.testId + "/" + childId); dirty.push(`sheet:${sh.testId}:${childId}`); }
    const tests = this.state.tests.map((t) => ({
      ...t, absent: t.absent.filter((id) => id !== childId),
      groups: t.groups.map((g) => { const words = { ...g.words }; delete words[childId]; return { ...g, childIds: g.childIds.filter((id) => id !== childId), words }; }).filter((g) => g.childIds.length > 0),
    })).filter((t) => t.groups.length > 0);
    this.kv.set(K.children, JSON.stringify(children));
    this.kv.set(K.tests, JSON.stringify(tests));
    this.commit({ children, sheets, tests }, [...dirty, ...this.state.tests.map((t) => `test:${t.id}`)]);
  }

  /** Removes the class, its pupils, tests and marks from this device. */
  removeClass() {
    this.commit({ klass: null, children: [], tests: [], sheets: new Map(), wordOfDay: [] }, this.wipe());
  }
  /** Takes the class off this device's storage and names every record that went. The caller commits. */
  private wipe(): string[] {
    const gone = ["class", ...this.state.children.map((c) => `child:${c.id}`), ...this.state.tests.map((t) => `test:${t.id}`),
      ...[...this.state.sheets.values()].map((s) => `sheet:${s.testId}:${s.childId}`), ...this.state.wordOfDay.map((w) => `wotd:${w.date}`)];
    for (const key of this.kv.keys()) if (key.startsWith(NS) && key !== K.dirty && key !== K.cursor) this.kv.remove(key);
    return gone;
  }

  // ---- tests -------------------------------------------------------------
  /** One Create action makes every test for the date. Replaces unmarked tests already planned for that date. */
  createTests(date: string, groups: NewGroup[]): Test | null {
    const klass = this.state.klass; if (!klass || groups.length === 0) return null;
    const existing = this.state.tests.find((t) => t.date === date);
    const at = this.stamp();
    const made: TestGroup[] = groups.map((g) => ({ id: newId("group"), ...g }));
    let test: Test;
    if (existing) {
      // Children who already have marks in the existing test keep their group and words.
      const marked = new Set([...this.state.sheets.values()].filter((s) => s.testId === existing.id && Object.keys(s.words).length > 0).map((s) => s.childId));
      const kept = existing.groups.map((g) => {
        const ids = g.childIds.filter((id) => marked.has(id));
        return { ...g, childIds: ids, words: Object.fromEntries(ids.map((id) => [id, g.words[id]])) };
      }).filter((g) => g.childIds.length > 0);
      const fresh = made.map((g) => {
        const ids = g.childIds.filter((id) => !marked.has(id));
        return { ...g, childIds: ids, words: Object.fromEntries(ids.map((id) => [id, g.words[id]])) };
      }).filter((g) => g.childIds.length > 0);
      test = { ...existing, groups: [...kept, ...fresh] };
    } else {
      test = { id: newId("test"), classId: klass.id, date, groups: made, status: "planned", absent: [], createdAt: at };
    }
    const tests = [...this.state.tests.filter((t) => t.id !== test.id), test].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    this.kv.set(K.tests, JSON.stringify(tests));
    this.commit({ tests }, [`test:${test.id}`]);
    return test;
  }

  private patchTest(testId: string, fn: (t: Test) => Test) {
    let changed = false;
    const tests = this.state.tests.map((t) => { if (t.id !== testId) return t; changed = true; return fn(t); });
    if (!changed) return;
    this.kv.set(K.tests, JSON.stringify(tests));
    this.commit({ tests }, [`test:${testId}`]);
  }

  /** Deletes a test day. Its marks go too unless keepMarks is set. */
  deleteTest(testId: string, keepMarks = false) {
    const tests = this.state.tests.filter((t) => t.id !== testId);
    const sheets = new Map(this.state.sheets); const dirty = [`test:${testId}`];
    if (!keepMarks) for (const [key, sh] of sheets) if (sh.testId === testId) { sheets.delete(key); this.kv.remove(K.sheet + testId + "/" + sh.childId); dirty.push(`sheet:${testId}:${sh.childId}`); }
    this.kv.set(K.tests, JSON.stringify(tests));
    this.commit({ tests, sheets }, dirty);
  }

  /** Print never changes marks; it only notes that the sheets have been printed. */
  notePrinted(testId: string) { this.patchTest(testId, (t) => (t.printedAt ? t : { ...t, printedAt: this.stamp() })); }
  noteDictated(testId: string) { this.patchTest(testId, (t) => (t.dictatedAt ? t : { ...t, dictatedAt: this.stamp(), status: t.status === "planned" ? "dictated" : t.status })); }
  setStatus(testId: string, status: Test["status"]) { this.patchTest(testId, (t) => (t.status === status ? t : { ...t, status })); }

  setAbsent(testId: string, childId: string, absent: boolean) {
    this.patchTest(testId, (t) => ({ ...t, absent: absent ? [...new Set([...t.absent, childId])] : t.absent.filter((id) => id !== childId) }));
  }

  // ---- marks -------------------------------------------------------------
  private writeSheet(testId: string, childId: string, date: string, change: (words: Record<string, Result>) => void) {
    const key = sheetKey(testId, childId);
    const had = this.state.sheets.get(key);
    const words = { ...(had?.words ?? {}) };
    change(words);
    const sheets = new Map(this.state.sheets);
    const storageKey = K.sheet + testId + "/" + childId;
    if (Object.keys(words).length === 0) {
      if (!had) return;
      sheets.delete(key); this.kv.remove(storageKey);
    } else {
      const sheet: MarkSheet = { childId, testId, date: had?.date ?? date, words, updatedAt: this.stamp() };
      sheets.set(key, sheet);
      this.kv.set(storageKey, JSON.stringify(sheet)); // on the device before anything else happens
    }
    this.commit({ sheets }, [`sheet:${testId}:${childId}`]);
  }

  /** Set or clear (null) one mark. Instant, silent, local first. */
  setMark(testId: string, childId: string, word: string, result: Result | null, date: string = this.today()) {
    this.writeSheet(testId, childId, date, (words) => { if (result) words[word] = result; else delete words[word]; });
  }

  /** "Rest all right": every unmarked word in the list becomes right. */
  markRestRight(testId: string, childId: string, wordList: string[], date: string = this.today()) {
    this.writeSheet(testId, childId, date, (words) => { for (const w of wordList) if (!words[w]) words[w] = "right"; });
  }

  /** Replace a whole sheet (imports). */
  putSheet(sheet: Omit<MarkSheet, "updatedAt"> & { updatedAt?: string }) {
    this.writeSheet(sheet.testId, sheet.childId, sheet.date, (words) => { for (const k of Object.keys(words)) delete words[k]; Object.assign(words, sheet.words); });
  }

  // ---- word of the day ---------------------------------------------------
  setWordOfDay(w: WordOfDay) {
    const wordOfDay = [...this.state.wordOfDay.filter((x) => x.date !== w.date), w].sort((a, b) => (a.date < b.date ? -1 : 1));
    this.kv.set(K.wotd, JSON.stringify(wordOfDay));
    this.commit({ wordOfDay }, [`wotd:${w.date}`]);
  }

  // ---- download / restore ------------------------------------------------
  /** Everything on this device, for "Download marks". */
  exportAll(): SpelljarBackup {
    const s = this.state;
    return { app: "Spelljar", version: 1, exportedAt: this.stamp(), class: s.klass, children: s.children, tests: s.tests, sheets: [...s.sheets.values()], wordOfDay: s.wordOfDay };
  }

  /** Replace this device's data with a Spelljar download. */
  restore(b: SpelljarBackup) {
    if (b.app !== "Spelljar" || !b.class) throw new Error("That does not look like a Spelljar download.");
    // One change, not two: were the old class removed first, a linked account would be told the class
    // record was deleted, and (the send being under way) never told about the new one.
    const gone = this.wipe();
    this.kv.set(K.klass, JSON.stringify(b.class));
    this.kv.set(K.children, JSON.stringify(b.children ?? []));
    this.kv.set(K.tests, JSON.stringify(b.tests ?? []));
    this.kv.set(K.wotd, JSON.stringify(b.wordOfDay ?? []));
    const sheets = new Map<string, MarkSheet>();
    for (const sh of b.sheets ?? []) { sheets.set(sheetKey(sh.testId, sh.childId), sh); this.kv.set(K.sheet + sh.testId + "/" + sh.childId, JSON.stringify(sh)); }
    this.commit({ klass: b.class, children: b.children ?? [], tests: b.tests ?? [], wordOfDay: b.wordOfDay ?? [], sheets },
      [...gone, ...(b.children ?? []).map((c) => `child:${c.id}`), ...(b.tests ?? []).map((t) => `test:${t.id}`), ...(b.sheets ?? []).map((s) => `sheet:${s.testId}:${s.childId}`), ...(b.wordOfDay ?? []).map((w) => `wotd:${w.date}`)]);
  }

  // ---- sync (installed by src/data/sync.ts once the teacher is signed in to StoryJar) ----
  setSyncAdapter(adapter: SyncAdapter | null) { this.adapter = adapter; this.commit({}, []); if (adapter) void this.flush(); }

  /** Queue every record on this device, for the first save to a StoryJar account. */
  markAllDirty() {
    const s = this.state;
    this.commit({}, [...(s.klass ? ["class"] : []), ...s.children.map((c) => `child:${c.id}`), ...s.tests.map((t) => `test:${t.id}`),
      ...[...s.sheets.values()].map((sh) => `sheet:${sh.testId}:${sh.childId}`), ...s.wordOfDay.map((w) => `wotd:${w.date}`)]);
  }

  /** Forget what was waiting to sync (the class is no longer kept in an account). */
  clearDirty() { this.dirty.clear(); this.kv.set(K.dirty, "[]"); this.commit({}, []); }

  /**
   * Take records that arrived from the account. A record changed on this device
   * and still waiting to be sent is kept, unless `force` says the account's copy
   * is the newer one. Never marks anything as changed, so nothing is sent back.
   * A deleted class record is ignored: an account never empties a device.
   */
  applyRemote(records: SyncRecord[], opts: { force?: boolean } = {}) {
    if (records.length === 0) return;
    let { klass, children, tests, wordOfDay } = this.state;
    const sheets = new Map(this.state.sheets);
    for (const r of records) {
      if (this.dirty.has(r.key)) {
        if (!opts.force) {
          const mine = r.key.startsWith("sheet:") ? this.recordFor(r.key) : null;
          if (!mine || (mine.value !== null && mine.updatedAt >= r.updatedAt)) continue;
        }
        this.dirty.delete(r.key);
      }
      const [kind, a, b] = r.key.split(":");
      if (kind === "class") { if (r.value) klass = r.value as ClassInfo; }
      else if (kind === "child") { children = children.filter((c) => c.id !== a); if (r.value) children = [...children, r.value as Child]; }
      else if (kind === "test") { tests = tests.filter((t) => t.id !== a); if (r.value) tests = [...tests, r.value as Test].sort((x, y) => x.date.localeCompare(y.date)); }
      else if (kind === "wotd") { wordOfDay = wordOfDay.filter((w) => w.date !== a); if (r.value) wordOfDay = [...wordOfDay, r.value as WordOfDay]; }
      else if (kind === "sheet") {
        if (r.value) { sheets.set(sheetKey(a, b), r.value as MarkSheet); this.kv.set(K.sheet + a + "/" + b, JSON.stringify(r.value)); }
        else { sheets.delete(sheetKey(a, b)); this.kv.remove(K.sheet + a + "/" + b); }
      }
    }
    if (klass) this.kv.set(K.klass, JSON.stringify(klass));
    this.kv.set(K.children, JSON.stringify(children));
    this.kv.set(K.tests, JSON.stringify(tests));
    this.kv.set(K.wotd, JSON.stringify(wordOfDay));
    this.kv.set(K.dirty, JSON.stringify([...this.dirty]));
    this.commit({ klass, children, tests, wordOfDay, sheets }, []);
  }

  /** The current value of a syncable record, or null when it has been deleted. */
  recordFor(key: string): SyncRecord {
    const s = this.state; const [kind, a, b] = key.split(":");
    let value: unknown | null = null; let updatedAt = this.stamp();
    if (kind === "class") value = s.klass;
    else if (kind === "child") value = s.children.find((c) => c.id === a) ?? null;
    else if (kind === "test") value = s.tests.find((t) => t.id === a) ?? null;
    else if (kind === "sheet") { const sh = s.sheets.get(sheetKey(a, b)); value = sh ?? null; if (sh) updatedAt = sh.updatedAt; }
    else if (kind === "wotd") value = s.wordOfDay.find((w) => w.date === a) ?? null;
    return { key, value, updatedAt };
  }

  pendingRecords(): SyncRecord[] { return [...this.dirty].map((k) => this.recordFor(k)); }

  private flushing = false;
  async flush(): Promise<void> {
    if (!this.adapter || this.flushing || this.dirty.size === 0) return;
    this.flushing = true;
    let again = false; // something changed while this send was under way: send once more
    try {
      const sent = this.pendingRecords();
      const acked = await this.adapter.push(sent);
      const sentAs = new Map(sent.map((r) => [r.key, JSON.stringify(r.value)]));
      // A record changed again while it was in flight stays dirty, whatever kind it is.
      for (const key of acked) if (JSON.stringify(this.recordFor(key).value) === sentAs.get(key)) this.dirty.delete(key);
      again = [...this.dirty].some((k) => JSON.stringify(this.recordFor(k).value) !== sentAs.get(k)); // not sent, or changed since
      this.kv.set(K.dirty, JSON.stringify([...this.dirty]));
      this.state = { ...this.state, sync: { status: this.dirty.size ? "pending" : "synced", pending: this.dirty.size } };
    } catch {
      this.state = { ...this.state, sync: { status: "offline", pending: this.dirty.size } };
    } finally {
      this.flushing = false;
      for (const fn of this.listeners) fn();
      if (again) void this.flush();
    }
  }
}

export interface SpelljarBackup {
  app: "Spelljar"; version: 1; exportedAt: string;
  class: ClassInfo | null; children: Child[]; tests: Test[]; sheets: MarkSheet[]; wordOfDay: WordOfDay[];
}

/** One first name per line. Trims, drops blanks, keeps the order typed. */
export function cleanNames(names: string[]): string[] {
  const lines = names.filter((l) => l.trim());
  // One line: commas, semicolons and tabs separate pupils. Several lines: each line is one pupil, so a second
  // column or "Surname, First" is a surname, which is cut to an initial later and never kept as a pupil.
  const parts = lines.length === 1 ? lines[0].split(/[,;\t]/)
    : lines.map((l) => { const m = l.match(/^([^,;\t]+),([^,;\t]+)$/); return m ? `${m[2]} ${m[1]}` : l.replace(/[,;\t]/g, " "); });
  return parts
    .map((n) => n.replace(/^\s*(?:\d+\s*[.):\-]\s*|\d+\s+|[-*•]\s+)/, "").replace(/\s+/g, " ").trim())
    .filter((n) => n.length > 0)
    .map((n) => (n === n.toLowerCase() ? n.charAt(0).toUpperCase() + n.slice(1) : n));
}
