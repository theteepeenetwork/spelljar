// Read-only views over the store's state. Cached per state object, so screens
// can call them freely. Nothing in this file changes a mark.
import { computeChild, setRank, snapshotChild, type ChildProgress, type RulesConfig } from "./rules";
import { isCheckId, sheetKey, type AppState } from "./store";
import type { Band, Child, MarkSheet, Test, TestGroup, TestStatus } from "./types";
import { addDays } from "../lib/dates";
import { LISTS, bandOfSet, listOfSet, sentenceFor, type WordList } from "./wordLists";

export function rulesOf(state: AppState): RulesConfig {
  return { secureAfter: state.klass?.secureAfter ?? 2, moveUp: state.klass?.moveUp ?? { kind: "allTen" } };
}

// ---- names ---------------------------------------------------------------
/** Duplicate first names get told apart in the order they were added: "Sam", "Sam 2". Type "Sam R" to choose your own. */
export function displayNames(children: Child[]): Map<string, string> {
  const count = new Map<string, number>();
  for (const c of children) count.set(c.firstName.toLowerCase(), (count.get(c.firstName.toLowerCase()) ?? 0) + 1);
  const seen = new Map<string, number>(); const out = new Map<string, string>();
  for (const c of children) {
    const k = c.firstName.toLowerCase(); const n = (seen.get(k) ?? 0) + 1; seen.set(k, n);
    out.set(c.id, (count.get(k) ?? 0) > 1 && n > 1 ? `${c.firstName} ${n}` : c.firstName);
  }
  return out;
}
/** Two letters for the initials avatar: "Ma" for Maya. Never a photo. */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length > 1 && parts[1].length <= 2) return (parts[0].slice(0, 1) + parts[1].slice(0, 1)).replace(/^./, (c) => c.toUpperCase());
  const two = parts[0].slice(0, 2);
  return two.charAt(0).toUpperCase() + two.slice(1).toLowerCase();
}
/** Rows truncate long names at 14 characters; panels show the full name. */
export function shortName(name: string, max = 14): string { return name.length > max ? name.slice(0, max - 1).trimEnd() + "…" : name; }
export function byName(a: { name: string }, b: { name: string }): number { return a.name.localeCompare(b.name, "en-GB", { sensitivity: "base" }); }

// ---- sheets --------------------------------------------------------------
const sheetsByChildCache = new WeakMap<ReadonlyMap<string, MarkSheet>, Map<string, MarkSheet[]>>();
export function sheetsByChild(state: AppState): Map<string, MarkSheet[]> {
  let m = sheetsByChildCache.get(state.sheets);
  if (!m) {
    m = new Map();
    for (const sh of state.sheets.values()) { const l = m.get(sh.childId); if (l) l.push(sh); else m.set(sh.childId, [sh]); }
    sheetsByChildCache.set(state.sheets, m);
  }
  return m;
}

// ---- tests ---------------------------------------------------------------
export type ChildMarking = "marked" | "partial" | "none" | "absent";

export function childMarking(state: AppState, test: Test, group: TestGroup, childId: string): ChildMarking {
  if (test.absent.includes(childId)) return "absent";
  const words = group.words[childId] ?? [];
  const sheet = state.sheets.get(sheetKey(test.id, childId));
  const done = sheet ? words.filter((w) => sheet.words[w]).length : 0;
  return done === 0 ? "none" : done >= words.length ? "marked" : "partial";
}

export interface GroupSummary {
  group: TestGroup; marked: number; absent: number; of: number; complete: boolean; started: boolean;
  band: Band; setFrom: number; setTo: number; ownSets: boolean; wordCount: number;
}

export function summariseGroup(state: AppState, test: Test, group: TestGroup): GroupSummary {
  let marked = 0, absent = 0, started = false;
  for (const id of group.childIds) {
    const m = childMarking(state, test, group, id);
    if (m === "marked") marked++; else if (m === "absent") absent++;
    if (m === "marked" || m === "partial") started = true;
  }
  const shape = groupShape(group);
  return { group, marked, absent, of: group.childIds.length, complete: group.childIds.length > 0 && marked + absent === group.childIds.length, started, ...shape };
}

/** Which sets a group's words come from, for its pill: "Next 200 · sets 14–15" or "Each child's own set · 4 to 10". */
export function groupShape(group: TestGroup): { band: Band; setFrom: number; setTo: number; ownSets: boolean; wordCount: number } {
  const lists = group.childIds.map((id) => group.words[id] ?? []);
  const first = lists[0] ?? [];
  const ownSets = lists.some((l) => l.length !== first.length || l.slice(0, Math.min(5, l.length)).some((w, i) => w !== first[i]));
  let from = Infinity, to = -Infinity;
  for (const l of lists) {
    const sets = dominantSets(l); if (sets.length === 0) continue;
    // On their own sets, the range is the set each child starts on ("4 to 10"), as the planner says it.
    for (const n of ownSets ? [sets[0]] : sets) { from = Math.min(from, n); to = Math.max(to, n); }
  }
  if (!isFinite(from)) { from = 1; to = 1; }
  return { band: bandOfSet(from), setFrom: from, setTo: to, ownSets, wordCount: first.length };
}

/** The sets a word list is mainly drawn from (a set counts when 5+ of its words are in the list). */
export function dominantSets(words: string[]): number[] {
  const inList = new Set(words); const out: number[] = [];
  for (const l of LISTS) for (const s of l.sets) if (s.words.filter((w) => inList.has(w)).length >= Math.min(5, s.words.length)) out.push(s.set);
  return out;
}

export function groupLabel(shape: { setFrom: number; setTo: number; ownSets: boolean }): string {
  if (shape.ownSets) return `Each child’s own set · ${shape.setFrom} to ${shape.setTo}`;
  const a = listOfSet(shape.setFrom), b = listOfSet(shape.setTo);
  const range = shape.setFrom === shape.setTo ? `set ${shape.setFrom}` : `sets ${shape.setFrom}–${shape.setTo}`;
  return a.id === b.id ? `${a.name.replace(" words", "")} · ${range}` : range.charAt(0).toUpperCase() + range.slice(1);
}

export interface TestSummary { test: Test; groups: GroupSummary[]; marked: number; absent: number; of: number; status: TestStatus; started: boolean; }

export function summariseTest(state: AppState, test: Test): TestSummary {
  const groups = test.groups.map((g) => summariseGroup(state, test, g));
  const marked = groups.reduce((n, g) => n + g.marked, 0), absent = groups.reduce((n, g) => n + g.absent, 0), of = groups.reduce((n, g) => n + g.of, 0);
  const started = groups.some((g) => g.started)
    || test.groups.some((g) => g.childIds.some((id) => Object.keys(state.sheets.get(sheetKey(test.id, id))?.words ?? {}).length > 0)); // marks tapped before "absent" count too
  const status: TestStatus = of > 0 && marked + absent === of && marked > 0 ? "marked" : started ? "marking" : test.dictatedAt ? "dictated" : "planned";
  return { test, groups, marked, absent, of, status, started };
}

// ---- class progress ------------------------------------------------------
export interface ChildRow { child: Child; name: string; initials: string; band: Band; list: WordList; progress: ChildProgress; }

export interface ClassProgress {
  rows: ChildRow[];                       // alphabetical
  byId: Map<string, ChildRow>;
  /** The latest test day with marks, or null before the first marked test. */
  latest: TestSummary | null;
  movedUp: ChildRow[]; readyToRecheck: ChildRow[]; reviewDue: ChildRow[]; noGain: ChildRow[];
  /** Children on each list (for the journey's text equivalent). */
  perList: { list: WordList; count: number }[];
  finished: ChildRow[];
}

const progressCache = new WeakMap<AppState, ClassProgress>();

export function classProgress(state: AppState): ClassProgress {
  const hit = progressCache.get(state); if (hit) return hit;
  const rules = rulesOf(state);
  const names = displayNames(state.children);
  const byChild = sheetsByChild(state);
  const withMarks = state.tests.map((t) => summariseTest(state, t)).filter((t) => t.started);
  const latest = withMarks.length ? withMarks[withMarks.length - 1] : null;
  const rows: ChildRow[] = state.children.map((child) => {
    const progress = computeChild(child.id, byChild.get(child.id) ?? [], state.tests, rules, latest?.test.date ?? null);
    const list = listOfSet(setRank(progress.currentSet));
    const name = names.get(child.id) ?? child.firstName;
    return { child, name, initials: initialsOf(name), band: list.band, list, progress };
  }).sort(byName);
  const out: ClassProgress = {
    rows, byId: new Map(rows.map((r) => [r.child.id, r])), latest,
    movedUp: rows.filter((r) => r.progress.flags.movedUp),
    readyToRecheck: rows.filter((r) => r.progress.flags.readyToRecheck),
    reviewDue: rows.filter((r) => r.progress.flags.reviewDue),
    noGain: rows.filter((r) => r.progress.flags.noGain),
    perList: LISTS.map((list) => ({ list, count: rows.filter((r) => r.progress.currentSet !== null && r.list.id === list.id).length })),
    finished: rows.filter((r) => r.progress.currentSet === null),
  };
  progressCache.set(state, out);
  return out;
}

/** How many children moved up a set in a given test day. */
export function movedUpIn(state: AppState, test: Test): number {
  const rules = rulesOf(state); const byChild = sheetsByChild(state); let n = 0;
  for (const g of test.groups) for (const id of g.childIds) {
    const sheets = byChild.get(id) ?? [];
    if (test.absent.includes(id) || !sheets.some((s) => s.testId === test.id)) continue;
    const before = snapshotChild(id, sheets, state.tests, rules, { before: test.date }).currentSet;
    const after = snapshotChild(id, sheets, state.tests, rules, { upTo: test.date }).currentSet;
    if (setRank(after) > setRank(before)) n++;
  }
  return n;
}

export interface MissedWord { word: string; wrong: number; of: number; }

/** Words ranked by how many children got them wrong in one test day ("14 of 24"). */
export function mostMissed(state: AppState, test: Test, limit = 5): MissedWord[] {
  const wrong = new Map<string, number>(), tried = new Map<string, number>();
  for (const g of test.groups) for (const id of g.childIds) {
    const sheet = state.sheets.get(sheetKey(test.id, id)); if (!sheet) continue;
    for (const w of g.words[id] ?? []) {
      const r = sheet.words[w]; if (!r) continue;
      tried.set(w, (tried.get(w) ?? 0) + 1);
      if (r === "wrong") wrong.set(w, (wrong.get(w) ?? 0) + 1);
    }
  }
  return [...wrong.entries()].map(([word, n]) => ({ word, wrong: n, of: tried.get(word) ?? n }))
    .sort((a, b) => b.wrong - a.wrong || a.word.localeCompare(b.word)).slice(0, limit);
}

// ---- word of the day (SPEC §4.7) ------------------------------------------
/**
 * The class's most commonly misspelled words: the latest marked test's first,
 * then earlier marked tests', newest first, so there are enough for a week.
 */
export function classMostMissed(state: AppState, limit = 12): MissedWord[] {
  const out: MissedWord[] = [], seen = new Set<string>();
  const marked = state.tests.map((t) => summariseTest(state, t)).filter((s) => s.started).reverse();
  for (const s of marked) {
    for (const m of mostMissed(state, s.test, limit)) if (!seen.has(m.word)) { seen.add(m.word); out.push(m); }
    if (out.length >= limit) break;
  }
  return out.slice(0, limit);
}

export interface DayWord { date: string; word: string; sentence: string; chosenFrom: "mostMissed" | "teacher"; saved: boolean; }

/**
 * A week of words of the day, Monday to Friday: one word a day for the whole
 * class, from its most commonly misspelled words, skipping words used in the
 * 4 weeks before. A word already saved for a date wins. A day is null when
 * there are no words left to suggest.
 */
export function wordsOfTheWeek(state: AppState, monday: string): { days: (DayWord | null)[]; candidates: MissedWord[] } {
  const candidates = classMostMissed(state);
  const dates = [0, 1, 2, 3, 4].map((i) => addDays(monday, i));
  const cut = addDays(monday, -28);
  const savedFor = (d: string) => state.wordOfDay.find((w) => w.date === d);
  const used = new Set(state.wordOfDay.filter((w) => w.date >= cut && w.date < monday).map((w) => w.word));
  for (const d of dates) { const s = savedFor(d); if (s) used.add(s.word); }
  const days = dates.map<DayWord | null>((date) => {
    const s = savedFor(date);
    if (s) return { date, word: s.word, sentence: s.sentence, chosenFrom: s.chosenFrom, saved: true };
    const pick = candidates.find((c) => !used.has(c.word));
    if (!pick) return null;
    used.add(pick.word);
    return { date, word: pick.word, sentence: sentenceFor(pick.word), chosenFrom: "mostMissed", saved: false };
  });
  return { days, candidates };
}

/** Sheets from 1:1 checks are not class tests. */
export function isClassTestSheet(sh: MarkSheet): boolean { return !isCheckId(sh.testId) && !sh.testId.startsWith("hub-"); }
