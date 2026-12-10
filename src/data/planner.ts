// Plan a test: suggested groups (SPEC §4.1).
import { setRank, type ChildProgress } from "./rules";
import type { Band, WordsPerTest } from "./types";
import { FIRST_SET, LAST_SET, bandOfSet, getSet, listOfSet, wordsOfSet } from "./wordLists";

export interface PlanChild { id: string; name: string; progress: ChildProgress; }

export interface SuggestedTest {
  key: string;                         // stable within one suggestion: "whole", "first100-below", ...
  title: string;                       // "Whole class", "Group: First 100", "Group: sets 20–29"
  whole: boolean;
  why: string;                         // "Most of the class is working on sets 11–17."
  band: Band;
  childIds: string[];
  names: string[];
  setFrom: number; setTo: number;
  /** True when each child is tested on their own set (answer sheets differ per child). */
  ownSets: boolean;
  label: string;                       // pill text
  words: Record<string, string[]>;
}

export interface PlanOptions {
  wordsPerTest: WordsPerTest;
  /** Override the first set of the whole-class test. */
  wholeStart?: number;
}

export const WINDOW = 7;      // the whole-class window: up to 7 consecutive sets
export const MAX_SLIPPED = 2; // a child's slipped words swapped into their list

function clampSet(n: number): number { return Math.min(LAST_SET, Math.max(FIRST_SET, n)); }

/** The window of up to 7 consecutive sets holding the most children (lowest window wins a tie). */
export function busiestWindow(currentSets: number[]): { from: number; to: number; count: number } | null {
  if (currentSets.length === 0) return null;
  let best: { from: number; to: number; count: number; lists: number } | null = null;
  for (let from = FIRST_SET; from <= LAST_SET; from++) {
    const to = Math.min(LAST_SET, from + WINDOW - 1);
    const inside = currentSets.filter((s) => s >= from && s <= to);
    if (inside.length === 0) continue;
    // Tighten to the sets children are actually on.
    const lo = Math.min(...inside), hi = Math.max(...inside);
    const lists = listOfSet(lo).id === listOfSet(hi).id ? 1 : 2;
    // Most children wins; on a tie, a window inside one word list, then the lowest.
    if (!best || inside.length > best.count || (inside.length === best.count && lists < best.lists)) best = { from: lo, to: hi, count: inside.length, lists };
  }
  if (!best) return null;
  return { from: best.from, to: best.to, count: best.count };
}

/** `n` consecutive sets starting at `start`, kept inside the lists. */
function setsFrom(start: number, n: number): number[] {
  const first = clampSet(Math.min(start, LAST_SET - n + 1));
  return Array.from({ length: n }, (_, i) => first + i).filter((s) => !!getSet(s));
}

/** A child's words: the sets' words, with up to 2 of their slipped words replacing the last ones. */
export function wordsForChild(sets: number[], progress: ChildProgress, wordsPerTest: number): string[] {
  const base = sets.flatMap(wordsOfSet).slice(0, wordsPerTest);
  const slipped = progress.slippedWords.map((s) => s.word).filter((w) => !base.includes(w)).slice(0, MAX_SLIPPED);
  if (slipped.length === 0) return base;
  return [...base.slice(0, Math.max(0, base.length - slipped.length)), ...slipped];
}

function label(from: number, to: number, own: boolean): string {
  if (own) return `Each child’s own set · ${from} to ${to}`;
  const a = listOfSet(from), b = listOfSet(to);
  const range = from === to ? `set ${from}` : `sets ${from}–${to}`;
  return a.id === b.id ? `${a.name.replace(" words", "")} · ${range}` : range.charAt(0).toUpperCase() + range.slice(1);
}

export function suggestTests(children: PlanChild[], opts: PlanOptions): SuggestedTest[] {
  const nSets = opts.wordsPerTest / 10;
  const kids = children.filter((c) => c.progress.currentSet !== null);
  if (kids.length === 0) return [];
  const cur = (c: PlanChild) => setRank(c.progress.currentSet);
  const win = busiestWindow(kids.map(cur))!;
  const out: SuggestedTest[] = [];

  // Whole class: the window's middle sets.
  const mid = Math.floor((win.from + win.to) / 2);
  const wholeSets = setsFrom(opts.wholeStart ?? Math.max(win.from, mid - Math.floor((nSets - 1) / 2)), nSets);
  const inWindow = kids.filter((c) => cur(c) >= win.from && cur(c) <= win.to);
  out.push(build("whole", inWindow.length === children.length ? "Whole class" : "Main group", true, `${inWindow.length === kids.length ? "The class" : "Most of the class"} is working on ${win.from === win.to ? `set ${win.from}` : `sets ${win.from}–${win.to}`}.`, inWindow, () => wholeSets, false, opts));

  // Everyone else: group tests by list band and by side of the window.
  const rest = kids.filter((c) => !inWindow.includes(c));
  const buckets = new Map<string, PlanChild[]>();
  for (const c of rest) {
    const key = `${bandOfSet(cur(c))}-${cur(c) < win.from ? "below" : "above"}`;
    buckets.set(key, [...(buckets.get(key) ?? []), c]);
  }
  const winBand = bandOfSet(win.from);
  for (const [key, group] of [...buckets.entries()].sort((a, b) => Math.min(...a[1].map(cur)) - Math.min(...b[1].map(cur)))) {
    const from = Math.min(...group.map(cur)), to = Math.max(...group.map(cur));
    const list = listOfSet(from); const below = key.endsWith("below");
    const own = to - from + 1 > nSets;
    const otherBand = list.band !== winBand;
    const title = otherBand ? `Group: ${list.name.replace(" words", "")}` : `Group: ${from === to ? `set ${from}` : `sets ${from}–${to}`}`;
    const why = list.id === "first100" && otherBand ? "Still on the first 100 words."
      : list.id === "y34" && otherBand ? "Finished the high-frequency lists."
      : below ? "Behind the whole-class sets." : "Ahead of the whole-class sets.";
    const whyOwn = own && group.length > 1 ? `${why} Each child has their own list, so dictate these one at a time.` : why;
    out.push(build(key, title, false, whyOwn, group, (c) => setsFrom(own ? cur(c) : from, nSets), own, opts));
  }
  return out;
}

function build(key: string, title: string, whole: boolean, why: string, group: PlanChild[], setsFor: (c: PlanChild) => number[], own: boolean, opts: PlanOptions): SuggestedTest {
  const sorted = [...group].sort((a, b) => setRank(a.progress.currentSet) - setRank(b.progress.currentSet) || a.name.localeCompare(b.name));
  const words: Record<string, string[]> = {};
  let from = Infinity, to = -Infinity;
  for (const c of sorted) {
    const sets = setsFor(c);
    words[c.id] = wordsForChild(sets, c.progress, opts.wordsPerTest);
    if (own) { from = Math.min(from, setRank(c.progress.currentSet)); to = Math.max(to, setRank(c.progress.currentSet)); }
    else { from = Math.min(from, sets[0]); to = Math.max(to, sets[sets.length - 1]); }
  }
  return { key, title, whole, why, band: bandOfSet(from), childIds: sorted.map((c) => c.id), names: sorted.map((c) => c.name), setFrom: from, setTo: to, ownSets: own, label: label(from, to, own), words };
}
