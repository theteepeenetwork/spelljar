// What each printed output contains, worked out from the store's state and the
// page's search parameters. Pure and read-only: nothing here changes a mark.
import { usualHand } from "../../lib/hand";
import { MAX_SLIPPED, wordsForChild } from "../../data/planner";
import { nextStep } from "../../data/rules";
import { groupLabel, groupShape, summariseTest, type ChildRow, type ClassProgress, type TestSummary } from "../../data/selectors";
import { sheetKey, type AppState } from "../../data/store";
import type { Band, Test, TestGroup } from "../../data/types";
import { getSet, listOfSet, sentenceFor, wordsOfSet } from "../../data/wordLists";
import { addDays, fromISO, longDate } from "../../lib/dates";

export const OUTPUTS = ["answer", "script", "check", "practice", "trace", "missing", "wordsearch", "sentences", "bingo", "cards", "booklet", "wotd", "record"] as const;
export type OutputId = (typeof OUTPUTS)[number];
export function isOutput(x: string | undefined): x is OutputId { return !!x && (OUTPUTS as readonly string[]).includes(x); }

export const OUTPUT_INFO: Record<OutputId, { title: string; blurb: string }> = {
  answer: { title: "Answer sheets", blurb: "One per child, named and numbered" },
  script: { title: "Dictation script", blurb: "Words and sentences to read aloud" },
  check: { title: "Targeted check sheets", blurb: "Only the words a child got wrong" },
  practice: { title: "Look, say, cover, write, check", blurb: "Handwriting lines, three goes at each word" },
  trace: { title: "Trace and write", blurb: "Go over each word twice, then write it" },
  missing: { title: "Missing letters", blurb: "Fill the gaps, with a word bank to help" },
  wordsearch: { title: "Wordsearch", blurb: "Find each word, across or down" },
  sentences: { title: "Sentences", blurb: "Write a sentence for each word" },
  bingo: { title: "Bingo boards", blurb: "Two boards each, ready to cut" },
  booklet: { title: "Booklet builder", blurb: "The activities you choose, one booklet per child" },
  cards: { title: "Flash cards", blurb: "Ten to a page: a whole set, ready to cut" },
  wotd: { title: "Word of the day", blurb: "A week of the class’s most-missed words, a poster a day" },
  record: { title: "Class record", blurb: "Every child, set by set, for your files" },
};
export const OUTPUT_GROUPS: { title: string; ids: OutputId[] }[] = [
  { title: "For a test", ids: ["answer", "script", "check"] },
  { title: "For practice", ids: ["practice", "trace", "missing", "wordsearch", "sentences", "bingo", "cards"] },
  { title: "Booklets", ids: ["booklet"] },
  { title: "For the wall and records", ids: ["wotd", "record"] },
];

export interface PrintCtx { state: AppState; progress: ClassProgress; today: string; params: URLSearchParams; }

/** A plain message shown instead of pages, with one link to the place that fixes it. */
export interface Problem { title: string; body: string; to: string; linkLabel: string; }
export type Plan<T> = ({ ok: true } & T) | { ok: false; problem: Problem };
const fail = (title: string, body: string, to = "/print", linkLabel = "Back to Print"): { ok: false; problem: Problem } => ({ ok: false, problem: { title, body, to, linkLabel } });

export function plural(n: number, one: string, many = one + "s"): string { return `${n} ${n === 1 ? one : many}`; }
export function nameList(names: string[]): string { return names.join(", "); }

// ---- which test ------------------------------------------------------------
export function testSummaries(state: AppState): TestSummary[] { return state.tests.map((t) => summariseTest(state, t)); }

/** The next planned test day: the first unmarked test from today on, else the most recent unmarked one. */
export function nextPlannedTest(state: AppState, today: string): Test | null {
  const open = testSummaries(state).filter((s) => s.status !== "marked");
  return (open.find((s) => s.test.date >= today) ?? open[open.length - 1])?.test ?? null;
}

function pickTest(ctx: PrintCtx, fallback: Test | null, none: { ok: false; problem: Problem }): Plan<{ test: Test }> {
  const id = ctx.params.get("test");
  if (id) {
    const t = ctx.state.tests.find((x) => x.id === id);
    return t ? { ok: true, test: t } : fail("That test is not here", "It may have been removed, or the link is from another class.");
  }
  return fallback ? { ok: true, test: fallback } : none;
}

function pickGroups(ctx: PrintCtx, test: Test): Plan<{ groups: TestGroup[] }> {
  const raw = ctx.params.get("group");
  if (!raw) return { ok: true, groups: test.groups };
  const ids = raw.split(",").filter(Boolean);
  const groups = test.groups.filter((g) => ids.includes(g.id));
  return groups.length ? { ok: true, groups } : fail("That test is not here", "The group in this link is not part of the test any more.");
}

function pickPupil(ctx: PrintCtx): Plan<{ rows: ChildRow[]; one: ChildRow | null }> {
  if (ctx.progress.rows.length === 0) return fail("No pupils yet", "Add your pupils first, then come back to print.", "/settings", "Go to Settings");
  const id = ctx.params.get("pupil");
  if (!id) return { ok: true, rows: ctx.progress.rows, one: null };
  const row = ctx.progress.byId.get(id);
  return row ? { ok: true, rows: [row], one: row } : fail("That pupil is not here", "They may have been removed from the class.");
}

function pickSet(ctx: PrintCtx): Plan<{ set: number | null }> {
  const raw = ctx.params.get("set");
  if (!raw) return { ok: true, set: null };
  const n = Number(raw);
  return Number.isInteger(n) && getSet(n) ? { ok: true, set: n } : fail("That set is not here", "Choose a set from the list on the Print page.");
}

const NO_PLANNED = fail("No test planned yet", "Plan a test first. Then you can print the answer sheets and the dictation script for it.", "/plan", "Plan a test");
const NO_MARKED = fail("No marked test yet", "Mark a test first. Then Spelljar knows which words each child needs to try again.", "/", "Go to Tests");

// ---- 1. answer sheets ------------------------------------------------------
export interface AnswerSheet { childId: string; name: string; lines: number; }
export type AnswerPlan = Plan<{ test: Test; groups: TestGroup[]; sheets: AnswerSheet[]; perPage: 1 | 2; pages: number }>;

export function answerPlan(ctx: PrintCtx): AnswerPlan {
  const t = pickTest(ctx, nextPlannedTest(ctx.state, ctx.today), NO_PLANNED); if (!t.ok) return t;
  const g = pickGroups(ctx, t.test); if (!g.ok) return g;
  const sheets: AnswerSheet[] = [];
  for (const group of g.groups) for (const id of group.childIds) {
    sheets.push({ childId: id, name: ctx.progress.byId.get(id)?.name ?? "", lines: (group.words[id] ?? []).length });
  }
  if (sheets.length === 0) return fail("Nobody is in this test", "Plan the test again to choose who sits it.", "/plan", "Plan a test");
  const perPage = ctx.params.get("per") === "1" ? 1 : 2;
  return { ok: true, test: t.test, groups: g.groups, sheets, perPage, pages: Math.ceil(sheets.length / perPage) };
}

// ---- 2. dictation script ---------------------------------------------------
export interface ScriptSwap { names: string; word: string; sentence: string; }
export interface ScriptRow { n: number; word: string; sentence: string; swaps: ScriptSwap[]; }
export interface ScriptSection { title: string; label: string; band: Band; names: string; rows: ScriptRow[]; }
export type ScriptBlock = { kind: "head"; section: ScriptSection; continued: boolean } | { kind: "row"; row: ScriptRow };
export type ScriptPlan = Plan<{ test: Test; sections: ScriptSection[]; pages: ScriptBlock[][] }>;

/** A list that differs from the main one in this many places or fewer is shown as swaps inside it. */
const MAX_INLINE_SWAPS = 3;
// Heights in millimetres, used to fill each A4 page without measuring the DOM.
const SCRIPT_PAGE = 261, SCRIPT_FIRST = 237, SCRIPT_ROW = 8.9, SCRIPT_SWAP = 6.6;
function headHeight(s: ScriptSection): number { return 15.5 + 4.6 * Math.max(1, Math.ceil(s.names.length / 112)); }

function scriptSections(ctx: PrintCtx, group: TestGroup): ScriptSection[] {
  const nameOf = (id: string) => ctx.progress.byId.get(id)?.name ?? "";
  const clusters = new Map<string, { words: string[]; ids: string[] }>();
  for (const id of group.childIds) {
    const words = group.words[id] ?? []; const key = words.join("\u0001");
    const had = clusters.get(key); if (had) had.ids.push(id); else clusters.set(key, { words, ids: [id] });
  }
  const all = [...clusters.values()];
  if (all.length === 0) return [];
  const main = all.reduce((a, b) => (b.ids.length > a.ids.length ? b : a));
  const mainIds = [...main.ids];
  const swapsAt = new Map<number, Map<string, string[]>>(); // position -> word -> names
  const apart: { words: string[]; ids: string[] }[] = [];
  for (const c of all) {
    if (c === main) continue;
    const diff = c.words.length === main.words.length ? c.words.map((w, i) => (w === main.words[i] ? -1 : i)).filter((i) => i >= 0) : null;
    if (!diff || diff.length > MAX_INLINE_SWAPS) { apart.push(c); continue; }
    mainIds.push(...c.ids);
    for (const i of diff) {
      const at = swapsAt.get(i) ?? new Map<string, string[]>(); swapsAt.set(i, at);
      at.set(c.words[i], [...(at.get(c.words[i]) ?? []), ...c.ids.map(nameOf)]);
    }
  }
  const section = (title: string, words: string[], ids: string[], withSwaps: boolean): ScriptSection => {
    const shape = groupShape({ ...group, childIds: ids, words: Object.fromEntries(ids.map((id) => [id, group.words[id] ?? []])) });
    const ordered = group.childIds.filter((id) => ids.includes(id));
    return {
      title, label: groupLabel(shape), band: shape.band, names: nameList(ordered.map(nameOf)),
      rows: words.map((word, i) => ({
        n: i + 1, word, sentence: sentenceFor(word),
        swaps: withSwaps ? [...(swapsAt.get(i)?.entries() ?? [])].map(([w, names]) => ({ names: nameList(names), word: w, sentence: sentenceFor(w) })) : [],
      })),
    };
  };
  return [
    section(apart.length ? `${group.title} · ${nameList(mainIds.map(nameOf))}` : group.title, main.words, mainIds, true),
    ...apart.map((c) => section(`${group.title} · ${nameList(c.ids.map(nameOf))}`, c.words, c.ids, false)),
  ];
}

export function scriptPlan(ctx: PrintCtx): ScriptPlan {
  const t = pickTest(ctx, nextPlannedTest(ctx.state, ctx.today), NO_PLANNED); if (!t.ok) return t;
  const g = pickGroups(ctx, t.test); if (!g.ok) return g;
  const sections = g.groups.flatMap((group) => scriptSections(ctx, group));
  if (sections.length === 0) return fail("Nobody is in this test", "Plan the test again to choose who sits it.", "/plan", "Plan a test");
  const pages: ScriptBlock[][] = [[]];
  let left = SCRIPT_FIRST;
  const newPage = () => { pages.push([]); left = SCRIPT_PAGE; };
  for (const s of sections) {
    const head = headHeight(s);
    const whole = head + s.rows.reduce((n, r) => n + SCRIPT_ROW + r.swaps.length * SCRIPT_SWAP, 0);
    // Keep a list on one page when it can be; otherwise keep its heading with at least three words.
    if (pages[pages.length - 1].length > 0 && (whole <= SCRIPT_PAGE ? left < whole : left < head + 3 * SCRIPT_ROW)) newPage();
    pages[pages.length - 1].push({ kind: "head", section: s, continued: false }); left -= head;
    for (const row of s.rows) {
      const h = SCRIPT_ROW + row.swaps.length * SCRIPT_SWAP;
      if (left < h) { newPage(); pages[pages.length - 1].push({ kind: "head", section: s, continued: true }); left -= head; }
      pages[pages.length - 1].push({ kind: "row", row }); left -= h;
    }
    left -= 5;
  }
  return { ok: true, test: t.test, sections, pages };
}

// ---- 3. targeted check sheets ------------------------------------------------
export interface CheckSheet { childId: string; name: string; words: string[]; part: number; parts: number; half: boolean; }
export type CheckPlan = Plan<{ test: Test; children: number; pages: CheckSheet[][]; nobody: boolean }>;
/** A child with this many words or fewer gets a half-page slip (two to an A4 page). */
export const CHECK_HALF = 5;
export const CHECK_FULL = 10;

export function checkPlan(ctx: PrintCtx): CheckPlan {
  const t = pickTest(ctx, ctx.progress.latest?.test ?? null, NO_MARKED); if (!t.ok) return t;
  const p = pickPupil(ctx); if (!p.ok) return p;
  const test = t.test;
  const sheets: CheckSheet[] = [];
  let children = 0;
  for (const row of p.rows) {
    const group = test.groups.find((g) => g.childIds.includes(row.child.id));
    const marks = ctx.state.sheets.get(sheetKey(test.id, row.child.id));
    if (!group || !marks) continue;
    const wrong = (group.words[row.child.id] ?? []).filter((w) => marks.words[w] === "wrong");
    if (wrong.length === 0) continue;
    children++;
    if (wrong.length <= CHECK_HALF) { sheets.push({ childId: row.child.id, name: row.name, words: wrong, part: 1, parts: 1, half: true }); continue; }
    const parts = Math.ceil(wrong.length / CHECK_FULL);
    for (let i = 0; i < parts; i++) sheets.push({ childId: row.child.id, name: row.name, words: wrong.slice(i * CHECK_FULL, (i + 1) * CHECK_FULL), part: i + 1, parts, half: false });
  }
  // Half-page slips pair up; a full sheet takes a page of its own.
  const pages: CheckSheet[][] = [];
  let open: CheckSheet[] | null = null;
  for (const s of sheets) {
    if (!s.half) { pages.push([s]); continue; }
    if (open) { open.push(s); open = null; } else { open = [s]; pages.push(open); }
  }
  return { ok: true, test, children, pages, nobody: sheets.length === 0 };
}

// ---- 4. practice sheets ------------------------------------------------------
export interface PracticeWord { word: string; again: boolean; }
export interface PracticePage { childId: string; name: string; possessive: string; subtitle: string; pill: string; band: Band; words: PracticeWord[]; missing: string[]; sentenceWord: string; part: number; parts: number; }
export type PracticePlan = Plan<{ pages: PracticePage[]; children: number; skipped: string[]; set: number | null; one: ChildRow | null; activity: Activity }>;
/** The kinds of practice sheet. "" is look, say, cover, write, check. */
export const ACTIVITIES = [
  { id: "", label: "Look, say, cover, write, check", detail: "look, cover, write, check, then missing letters and a sentence" },
  { id: "trace", label: "Trace and write", detail: "go over each pale word twice, then write it on the lines" },
  { id: "missing", label: "Missing letters", detail: "fill the gaps, then write the whole word" },
  { id: "wordsearch", label: "Wordsearch", detail: "find each word, across or down" },
  { id: "sentences", label: "Sentences", detail: "write a sentence for each word" },
  { id: "bingo", label: "Bingo boards", detail: "two boards each, cut along the dashed line" },
] as const;
export type Activity = (typeof ACTIVITIES)[number]["id"];
export function activityOf(params: URLSearchParams): Activity {
  const raw = params.get("sheet") ?? "";
  return (ACTIVITIES.find((a) => a.id === raw)?.id ?? "") as Activity;
}
/** The practice outputs: each activity has its own card on Print. */
export const PRACTICE_OUTPUTS = ["practice", "trace", "missing", "wordsearch", "sentences", "bingo"] as const;
export type PracticeOutput = (typeof PRACTICE_OUTPUTS)[number];
export function isPracticeOutput(o: OutputId): o is PracticeOutput { return (PRACTICE_OUTPUTS as readonly string[]).includes(o); }
/** /print/practice keeps working for older links that carry ?sheet=. */
export function activityFor(output: PracticeOutput, params: URLSearchParams): Activity { return output === "practice" ? activityOf(params) : output; }
export function outputOfActivity(a: Activity): PracticeOutput { return a === "" ? "practice" : a; }

/** Joined handwriting or print letters for this printout: the class's usual style (Settings), or the opposite when ?hand=swap. */
export function handFor(ctx: Pick<PrintCtx, "state" | "params">): "print" | "joined" {
  const usual = usualHand(ctx.state.klass);
  return ctx.params.get("hand") === "swap" ? (usual === "joined" ? "print" : "joined") : usual;
}
/** Words on one page for each kind of sheet. */
const PER_PAGE: Record<Activity, number> = { "": 6, trace: 10, missing: 10, wordsearch: 10, sentences: 5, bingo: 12 };
/** Most words a child gets across the other activities: a whole set. */
const ACTIVITY_WORDS = 10;

/** The same shuffle every time for the same seed, so a reprint matches the copy already sent home. */
export function seeded(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function shuffled<T>(items: T[], rnd: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Letters along each side of a wordsearch (bigger only if a word is longer). */
export const WORDSEARCH_SIZE = 14;
export interface Wordsearch { size: number; cells: string[]; placed: string[]; }
/** A square grid with each word written across or down (never backwards or diagonal: these are six- to nine-year-olds). */
export function wordsearch(words: string[], seed: string): Wordsearch {
  const plain = (w: string) => [...w.toLowerCase()].filter((c) => /\p{L}/u.test(c));
  const longest = Math.max(0, ...words.map((w) => plain(w).length));
  for (let size = Math.max(WORDSEARCH_SIZE, longest + 1); ; size++) {
    const rnd = seeded(`${seed}:${size}`);
    const grid: string[] = Array(size * size).fill("");
    const placed: string[] = [];
    // Longest first: they are the hardest to fit.
    for (const word of [...words].sort((a, b) => plain(b).length - plain(a).length)) {
      const letters = plain(word);
      for (let attempt = 0; attempt < 200; attempt++) {
        const down = rnd() < 0.5;
        const r = Math.floor(rnd() * (down ? size - letters.length + 1 : size)), c = Math.floor(rnd() * (down ? size : size - letters.length + 1));
        const at = (i: number) => (down ? (r + i) * size + c : r * size + c + i);
        if (!letters.every((ch, i) => grid[at(i)] === "" || grid[at(i)] === ch)) continue;
        letters.forEach((ch, i) => { grid[at(i)] = ch; });
        placed.push(word); break;
      }
    }
    if (placed.length < words.length && size < 18) continue; // did not all fit: try a bigger grid
    const fill = "abcdefghiklmnoprstuwy";
    return { size, cells: grid.map((ch) => ch || fill[Math.floor(rnd() * fill.length)]), placed: words.filter((w) => placed.includes(w)) };
  }
}

/** Two bingo boards for one child: the same words, in a different order on each. */
export function bingoBoards(words: string[], seed: string): { cols: number; boards: string[][] } {
  const n = words.length >= 9 ? 9 : words.length >= 6 ? 6 : words.length >= 4 ? 4 : words.length;
  const cols = n === 9 || n === 6 ? 3 : n === 4 ? 2 : Math.max(1, n);
  return { cols, boards: [0, 1].map((i) => shuffled(words, seeded(`${seed}:${i}`)).slice(0, n)) };
}
/** The artboard's sheet: six words, three with missing letters, one sentence. */
export const PRACTICE_WORDS = 6;

const COUNT_WORD = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
function againPhrase(n: number): string { return `${COUNT_WORD[n] ?? n} ${n === 1 ? "word" : "words"} to look at again`; }
export function possessive(name: string): string { return /s$/i.test(name) ? `${name}’` : `${name}’s`; }

function practiceFor(row: ChildRow, forced: number | null, max: number = PRACTICE_WORDS): { words: PracticeWord[]; subtitle: string; set: number | null } | null {
  const p = row.progress;
  if (forced !== null) {
    return { words: wordsOfSet(forced).map((word) => ({ word, again: p.states.get(word) === "slipped" })), subtitle: `Set ${forced}`, set: forced };
  }
  const cur = p.sets.find((s) => s.set === p.currentSet) ?? null;
  const inSet = new Set(cur?.words.map((w) => w.word) ?? []);
  // One page per child: up to two words to look at again, then focus words in set order.
  const again = p.slippedWords.map((s) => s.word).filter((w) => !inSet.has(w)).slice(0, MAX_SLIPPED);
  const chosen = new Set(p.focusWords.slice(0, max - again.length));
  if (cur) {
    // Top up from the current set: words still to learn first, secure words last.
    const order = ["slipped", "notyet", "unchecked", "correct", "secure"];
    const rest = cur.words.filter((w) => !chosen.has(w.word)).sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state));
    for (const w of rest) { if (chosen.size + again.length >= max) break; chosen.add(w.word); }
  }
  const fromSet = cur ? cur.words.filter((w) => chosen.has(w.word)).map((w) => ({ word: w.word, again: w.state === "slipped" })) : [];
  const words = [...fromSet, ...again.map((word) => ({ word, again: true }))];
  if (words.length === 0) return null;
  const subtitle = cur ? (again.length ? `Set ${cur.set}, plus ${againPhrase(again.length)}` : `Set ${cur.set}`) : againPhrase(again.length).replace(/^./, (c) => c.toUpperCase());
  return { words, subtitle, set: cur?.set ?? null };
}

/** "p l _ _ s e": one or two letters left out, the same ones every time. */
export function missingLetters(word: string): string {
  const letters = [...word];
  const idx = letters.map((c, i) => (/\p{L}/u.test(c) ? i : -1)).filter((i) => i >= 0);
  const n = idx.length;
  const want = n <= 4 ? 1 : 2;
  let start = Math.max(1, Math.floor((n - want) / 2));
  // Prefer the tricky middle: a pair of vowels side by side.
  const vowel = (k: number) => /[aeiou]/i.test(letters[idx[k]]);
  if (want === 2) for (let k = 1; k <= n - 3; k++) if (vowel(k) && vowel(k + 1) && idx[k + 1] === idx[k] + 1) { start = k; break; }
  const hide = new Set(n <= 2 ? idx.slice(-1) : idx.slice(start, start + want));
  return letters.map((c, i) => (hide.has(i) ? "_" : c)).join(" ");
}

function chunkEvenly<T>(items: T[], max: number): T[][] {
  const parts = Math.max(1, Math.ceil(items.length / max)); const size = Math.ceil(items.length / parts);
  return Array.from({ length: parts }, (_, i) => items.slice(i * size, (i + 1) * size)).filter((c) => c.length > 0);
}

export function practicePlan(ctx: PrintCtx, forActivity?: Activity, fullSet = false): PracticePlan {
  const p = pickPupil(ctx); if (!p.ok) return p;
  const s = pickSet(ctx); if (!s.ok) return s;
  const activity = forActivity ?? activityOf(ctx.params);
  const pages: PracticePage[] = []; const skipped: string[] = []; let children = 0;
  for (const row of p.rows) {
    const made = practiceFor(row, s.set, activity === "" && !fullSet ? PRACTICE_WORDS : ACTIVITY_WORDS);
    if (!made) { skipped.push(row.name); continue; }
    children++;
    const chunks = chunkEvenly(made.words, PER_PAGE[activity]);
    const setForPill = made.set ?? row.progress.slippedWords[0]?.set ?? null;
    chunks.forEach((words, i) => pages.push({
      childId: row.child.id, name: row.name, possessive: possessive(row.name), subtitle: made.subtitle,
      pill: setForPill !== null ? `${listOfSet(setForPill).name.replace(" words", "")} · set ${setForPill}` : "", band: setForPill !== null ? listOfSet(setForPill).band : row.band,
      words, missing: words.slice(0, 3).map((w) => missingLetters(w.word)), sentenceWord: (words[1] ?? words[0]).word, part: i + 1, parts: chunks.length,
    }));
  }
  return { ok: true, pages, children, skipped, set: s.set, one: p.one, activity };
}

// ---- 4c. booklets -------------------------------------------------------------
export interface Booklet { childId: string; name: string; possessive: string; pill: string; band: Band; subtitle: string; words: string[]; parts: { activity: Activity; page: PracticePage }[]; }
export type BookletPlan = Plan<{ booklets: Booklet[]; activities: Activity[]; pages: number; skipped: string[]; set: number | null; one: ChildRow | null }>;
/** The activities ticked for a booklet, in the order they are bound. All of them until the teacher unticks one. */
export function bookletActivities(params: URLSearchParams): Activity[] {
  const raw = params.get("acts");
  if (raw === null) return ACTIVITIES.map((a) => a.id);
  const want = new Set(raw.split(",").map((a) => (a === "lscwc" ? "" : a)));
  return ACTIVITIES.map((a) => a.id).filter((a) => want.has(a));
}
export function bookletParam(acts: Activity[]): string { return acts.map((a) => a || "lscwc").join(","); }
/** One booklet per child: each chosen activity on the same ten words. No cover. */
export function bookletPlan(ctx: PrintCtx): BookletPlan {
  const activities = bookletActivities(ctx.params);
  const plans = activities.map((a) => ({ a, plan: practicePlan(ctx, a, true) }));
  const first = practicePlan(ctx, "wordsearch", true); // ten words on one page: the booklet's word list
  if (!first.ok) return first;
  const booklets: Booklet[] = first.pages.map((cover) => ({
    childId: cover.childId, name: cover.name, possessive: cover.possessive, pill: cover.pill, band: cover.band, subtitle: cover.subtitle, words: cover.words.map((w) => w.word),
    parts: plans.flatMap(({ a, plan }) => (plan.ok ? plan.pages.filter((p) => p.childId === cover.childId).map((page) => ({ activity: a, page })) : [])),
  }));
  return { ok: true, booklets, activities, pages: booklets.reduce((n, b) => n + b.parts.length, 0), skipped: first.skipped, set: first.set, one: first.one };
}

/** "week of 14 December": the Monday the sheet goes home for. */
export function weekOf(today: string): string {
  const day = fromISO(today).getDay(); // 0 Sunday .. 6 Saturday
  const monday = addDays(today, day === 1 ? 0 : (8 - day) % 7);
  return `week of ${longDate(monday).replace(/^\S+ /, "")}`;
}

// ---- 5. flash cards ----------------------------------------------------------
export interface FlashCard { label: string; word: string; again: boolean; }
export interface FlashPage { key: string; cards: FlashCard[]; }
export type FlashPlan = Plan<{ pages: FlashPage[]; skipped: string[]; set: number | null; one: ChildRow | null; plain: boolean }>;

export function flashPlan(ctx: PrintCtx): FlashPlan {
  const s = pickSet(ctx); if (!s.ok) return s;
  // A plain set: no child, no names.
  if (!ctx.params.get("pupil") && s.set !== null) {
    const set = s.set;
    return { ok: true, pages: [{ key: `set-${set}`, cards: wordsOfSet(set).map((word) => ({ label: `Set ${set}`, word, again: false })) }], skipped: [], set, one: null, plain: true };
  }
  const p = pickPupil(ctx); if (!p.ok) return p;
  const pages: FlashPage[] = []; const skipped: string[] = [];
  for (const row of p.rows) {
    const pr = row.progress;
    const set = s.set ?? pr.currentSet;
    if (set === null) { skipped.push(row.name); continue; }
    // Their own set: up to two slipped words take the place of the set's last words, as in their test.
    const words = s.set !== null ? wordsOfSet(set) : wordsForChild([set], pr, wordsOfSet(set).length);
    pages.push({ key: row.child.id, cards: words.map((word) => ({
      label: row.name,
      word, again: pr.states.get(word) === "slipped",
    })) });
  }
  return { ok: true, pages, skipped, set: s.set, one: p.one, plain: false };
}

// ---- 7. class record ---------------------------------------------------------
export interface RecordRow { childId: string; name: string; set: string; list: string; secure: number; correct: number; slipped: number; next: string; }
export type RecordPlan = Plan<{ pages: RecordRow[][]; children: number }>;
export const RECORD_FIRST = 25, RECORD_REST = 28;

export function recordPlan(ctx: PrintCtx): RecordPlan {
  const rows = ctx.progress.rows;
  if (rows.length === 0) return fail("No pupils yet", "Add your pupils first, then come back to print.", "/settings", "Go to Settings");
  const all: RecordRow[] = rows.map((r) => ({
    childId: r.child.id, name: r.name,
    set: r.progress.currentSet === null ? "Finished" : `Set ${r.progress.currentSet}`,
    list: r.progress.currentSet === null ? "All lists" : r.list.name.replace(" words", ""),
    secure: r.progress.counts.secure, correct: r.progress.counts.correct, slipped: r.progress.counts.slipped,
    next: nextStep(r.progress).text,
  }));
  const pages: RecordRow[][] = [all.slice(0, RECORD_FIRST)];
  for (let i = RECORD_FIRST; i < all.length; i += RECORD_REST) pages.push(all.slice(i, i + RECORD_REST));
  return { ok: true, pages, children: all.length };
}

// ---- links -------------------------------------------------------------------
export function outputHref(output: OutputId, params: URLSearchParams): string {
  const q = params.toString();
  return `/print/${output}${q ? `?${q}` : ""}`;
}
