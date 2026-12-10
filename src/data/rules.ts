// The core rule set (SPEC §3): word states and child-level rules.
// Pure functions only; nothing here reads storage or the clock.
import { ALL_SETS, LAST_SET, setsContaining, wordsOfSet, type WordSet } from "./wordLists";
import type { MarkSheet, MoveUpRule, Result, Test, WordState } from "./types";

export interface RulesConfig { secureAfter: number; moveUp: MoveUpRule; }
export const DEFAULT_RULES: RulesConfig = { secureAfter: 2, moveUp: { kind: "allTen" } };

export interface HistoryEntry { date: string; result: Result; testId: string; }

/** A child x word has exactly one state, from that word's marks oldest -> newest. */
export function wordState(history: Result[], secureAfter: number): WordState {
  if (history.length === 0) return "unchecked";
  const latest = history[history.length - 1];
  if (latest === "right") {
    let run = 0;
    for (let i = history.length - 1; i >= 0 && history[i] === "right"; i--) run++;
    return run >= secureAfter ? "secure" : "correct";
  }
  return history.slice(0, -1).includes("right") ? "slipped" : "notyet";
}

export interface HistoryOptions {
  /** Only marks dated on or before this date. */
  upTo?: string;
  /** Only marks dated strictly before this date. */
  before?: string;
  /** Leave this test's marks out (the 1:1 check shows today's marks as badges until it is finished). */
  excludeTestId?: string;
}

/**
 * One child's mark history per word, oldest -> newest. "Across different tests"
 * means different days: two marks for a word on the same date (a class test and
 * a 1:1 check, say) count once, and the one saved last wins.
 */
export function buildHistory(sheets: MarkSheet[], opts: HistoryOptions = {}): Map<string, HistoryEntry[]> {
  const perWord = new Map<string, Map<string, HistoryEntry & { at: string }>>();
  for (const sh of sheets) {
    if (opts.upTo && sh.date > opts.upTo) continue;
    if (opts.before && sh.date >= opts.before) continue;
    if (opts.excludeTestId && sh.testId === opts.excludeTestId) continue;
    for (const word in sh.words) {
      let byDate = perWord.get(word);
      if (!byDate) perWord.set(word, (byDate = new Map()));
      const had = byDate.get(sh.date);
      if (!had || sh.updatedAt >= had.at) byDate.set(sh.date, { date: sh.date, result: sh.words[word], testId: sh.testId, at: sh.updatedAt });
    }
  }
  const out = new Map<string, HistoryEntry[]>();
  for (const [word, byDate] of perWord) {
    out.set(word, [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).map(({ date, result, testId }) => ({ date, result, testId })));
  }
  return out;
}

export interface SetProgress {
  set: number;
  words: { word: string; state: WordState }[];
  /** Words that are Correct or Secure. */
  ok: number;
  secure: number;
  slipped: number;
  notyet: number;
  unchecked: number;
  /** The child has moved past this set under the class's moving-up rule. */
  passed: boolean;
}

export interface ChildSnapshot {
  states: Map<string, WordState>;
  history: Map<string, HistoryEntry[]>;
  sets: SetProgress[];
  /** The set the child is working on, or null when every list is finished ("All lists secure"). */
  currentSet: number | null;
}

/** For ordering: a finished child sits one past the last set. */
export function setRank(currentSet: number | null): number { return currentSet ?? LAST_SET + 1; }

function wordsNeeded(size: number, rule: MoveUpRule): number {
  return rule.kind === "nineOfTen" ? Math.max(1, size - 1) : size;
}

/** Sets a child has passed by scoring well on a test (only under the "testScore" rule). */
function setsPassedByScore(childId: string, sheets: MarkSheet[], tests: Test[], percent: number, opts: HistoryOptions): Set<number> {
  const passed = new Set<number>();
  const sheetByTest = new Map(sheets.map((s) => [s.testId, s]));
  for (const t of tests) {
    if (opts.upTo && t.date > opts.upTo) continue;
    if (opts.before && t.date >= opts.before) continue;
    const sheet = sheetByTest.get(t.id);
    const words = t.groups.find((g) => g.childIds.includes(childId))?.words[childId];
    if (!sheet || !words || words.length === 0) continue;
    if (words.some((w) => !sheet.words[w])) continue; // not fully marked yet
    const right = words.filter((w) => sheet.words[w] === "right").length;
    if (right * 100 < percent * words.length) continue;
    const inTest = new Set(words);
    for (const s of ALL_SETS) {
      // "Covered" allows for the one or two words swapped out for the child's slipped words.
      const covered = s.words.filter((w) => inTest.has(w)).length;
      if (covered >= Math.max(1, s.words.length - 2)) passed.add(s.set);
    }
  }
  return passed;
}

export function summariseSet(s: WordSet, states: Map<string, WordState>): Omit<SetProgress, "passed"> {
  const words = s.words.map((word) => ({ word, state: states.get(word) ?? ("unchecked" as WordState) }));
  const n = (st: WordState) => words.filter((w) => w.state === st).length;
  const secure = n("secure");
  return { set: s.set, words, ok: secure + n("correct"), secure, slipped: n("slipped"), notyet: n("notyet"), unchecked: n("unchecked") };
}

/**
 * Sets the child has, at some point, had enough words right in at once.
 * A passed set stays passed: when one of its words is later spelt wrong the
 * word becomes Slipped and the set is "review due", but the child is not sent
 * back to it. (Without this, "a set below the current set contains a Slipped
 * word" could never be true.)
 */
function setsEverPassed(history: Map<string, HistoryEntry[]>, rules: RulesConfig): Set<number> {
  const byDate = new Map<string, [string, Result][]>();
  for (const [word, h] of history) for (const e of h) {
    const list = byDate.get(e.date); if (list) list.push([word, e.result]); else byDate.set(e.date, [[word, e.result]]);
  }
  const latest = new Map<string, Result>();
  const passed = new Set<number>();
  for (const date of [...byDate.keys()].sort()) {
    const touched = new Set<number>();
    for (const [word, result] of byDate.get(date)!) { latest.set(word, result); for (const n of setsContaining(word)) touched.add(n); }
    for (const n of touched) {
      if (passed.has(n)) continue;
      const words = wordsOfSet(n);
      if (words.filter((w) => latest.get(w) === "right").length >= wordsNeeded(words.length, rules.moveUp)) passed.add(n);
    }
  }
  return passed;
}

/** Everything about one child at a point in time, from their mark sheets. */
export function snapshotChild(childId: string, sheets: MarkSheet[], tests: Test[], rules: RulesConfig, opts: HistoryOptions = {}): ChildSnapshot {
  const history = buildHistory(sheets, opts);
  const states = new Map<string, WordState>();
  for (const [word, h] of history) states.set(word, wordState(h.map((e) => e.result), rules.secureAfter));
  const ever = setsEverPassed(history, rules);
  const byScore = rules.moveUp.kind === "testScore" ? setsPassedByScore(childId, sheets, tests, rules.moveUp.percent, opts) : null;
  const sets: SetProgress[] = ALL_SETS.map((s) => ({ ...summariseSet(s, states), passed: ever.has(s.set) || !!byScore?.has(s.set) }));
  // Current set: the lowest-numbered set the child has not yet passed.
  const current = sets.find((s) => !s.passed);
  return { states, history, sets, currentSet: current ? current.set : null };
}

export interface ChildFlags {
  /** Current set went up after the latest marked test the class has. */
  movedUp: boolean;
  /** 9 or 10 of the current set's words are Correct or Secure. */
  readyToRecheck: boolean;
  /** A set below the current set has a Slipped word. */
  reviewDue: boolean;
  /** The current set has not changed across the last 3 marked tests (absences don't count). */
  noGain: boolean;
}

export interface ChildProgress extends ChildSnapshot {
  childId: string;
  flags: ChildFlags;
  rightOnCurrentSet: number;
  /** Sets below the current one that hold a Slipped word, lowest first. */
  reviewSets: number[];
  counts: { secure: number; correct: number; slipped: number; notyet: number };
  /** Not-yet words on the current set. */
  focusWords: string[];
  slippedWords: { word: string; set: number; date: string }[];
  /** How many class tests this child has been marked on. */
  testsSat: number;
  /** Set the child was on before the latest marked test, when they moved up in it. */
  movedFrom: number | null;
}

/** Tests the child was actually marked on (absent tests and 1:1 checks do not count), oldest first. */
export function testsSatBy(childId: string, sheets: MarkSheet[], tests: Test[]): Test[] {
  const marked = new Set(sheets.filter((s) => Object.keys(s.words).length > 0).map((s) => s.testId));
  return tests.filter((t) => marked.has(t.id) && !t.absent.includes(childId)).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

export const NO_GAIN_TESTS = 3;

export function computeChild(childId: string, sheets: MarkSheet[], tests: Test[], rules: RulesConfig, latestMarkedTestDate: string | null): ChildProgress {
  const snap = snapshotChild(childId, sheets, tests, rules);
  const cur = snap.sets.find((s) => s.set === snap.currentSet) ?? null;
  const reviewSets = snap.sets.filter((s) => s.slipped > 0 && s.set < setRank(snap.currentSet)).map((s) => s.set);

  const sat = testsSatBy(childId, sheets, tests);
  let noGain = false;
  if (snap.currentSet !== null && sat.length >= NO_GAIN_TESTS) {
    const third = sat[sat.length - NO_GAIN_TESTS];
    noGain = snapshotChild(childId, sheets, tests, rules, { before: third.date }).currentSet === snap.currentSet;
  }

  let movedUp = false; let movedFrom: number | null = null;
  if (latestMarkedTestDate && sat.some((t) => t.date === latestMarkedTestDate)) {
    const before = snapshotChild(childId, sheets, tests, rules, { before: latestMarkedTestDate }).currentSet;
    const after = snapshotChild(childId, sheets, tests, rules, { upTo: latestMarkedTestDate }).currentSet;
    if (setRank(after) > setRank(before)) { movedUp = true; movedFrom = before; }
  }

  const slippedWords: ChildProgress["slippedWords"] = [];
  const seen = new Set<string>();
  for (const s of snap.sets) for (const w of s.words) {
    if (w.state !== "slipped" || seen.has(w.word)) continue;
    seen.add(w.word);
    const h = snap.history.get(w.word)!;
    slippedWords.push({ word: w.word, set: s.set, date: h[h.length - 1].date });
  }
  const counts = { secure: 0, correct: 0, slipped: 0, notyet: 0 };
  for (const st of snap.states.values()) if (st !== "unchecked") counts[st]++;

  return {
    ...snap, childId,
    flags: { movedUp, readyToRecheck: !!cur && cur.words.length - cur.ok <= 1 && cur.ok >= 1, reviewDue: reviewSets.length > 0, noGain },
    rightOnCurrentSet: cur?.ok ?? 0,
    reviewSets, counts,
    focusWords: cur ? cur.words.filter((w) => w.state === "notyet").map((w) => w.word) : [],
    slippedWords, testsSat: sat.length, movedFrom,
  };
}

/** The plain-English next step shown on Progress and the Child panel (SPEC §4.4). */
export function nextStep(p: ChildProgress): { text: string; tone: "berry" | "sun" | "sky" | "green" | "quiet" } {
  if (p.currentSet === null) return { text: "All lists secure", tone: "green" };
  if (p.flags.reviewDue) return { text: `Review set ${p.reviewSets[0]}: a word slipped`, tone: "berry" };
  if (p.flags.noGain) return { text: `Same set ${NO_GAIN_TESTS} tests: try a 1:1`, tone: "sun" };
  if (p.flags.readyToRecheck) return { text: `Re-check set ${p.currentSet}`, tone: "sky" };
  const cur = p.sets.find((s) => s.set === p.currentSet)!;
  const size = cur.words.length;
  if (cur.ok + cur.notyet + cur.slipped === 0) return { text: `Set ${p.currentSet} · not tested yet`, tone: "quiet" };
  return { text: `Set ${p.currentSet} · ${p.rightOnCurrentSet} of ${size} right`, tone: "quiet" };
}
