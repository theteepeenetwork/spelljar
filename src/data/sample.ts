// "Year 3 Rowan": the illustrative class used in every design, turned into a
// real mark history so the screens can be checked against the artboards.
// Built from data/sample-class.json; nothing here is a real child.
import sample from "../../data/sample-class.json";
import { addDays, nextTestDate } from "../lib/dates";
import type { SpelljarBackup } from "./store";
import type { Child, ClassInfo, MarkSheet, Result, Test } from "./types";
import { setsContaining, wordsOfSet } from "./wordLists";

const MOVED_T3 = ["Maya", "Mohammed", "Freya", "Zainab", "Evie", "Sophie"]; // 6 moved up a set last week
const MOVED_T2 = ["Grace", "Ruby", "Lily"];
const MOVED_T1 = ["Isla", "Aisha"];

function firstRight(set: number, right: number): Record<string, Result> {
  // A few words sit in two sets ("one" is in sets 6 and 23) and share one history.
  // The sample marks those right first, so a child is not shown slipping on a
  // word from a set they finished long ago just by meeting it again.
  const words = wordsOfSet(set);
  const seenBefore = (w: string) => setsContaining(w).some((n) => n < set);
  const order = [...words.filter(seenBefore), ...words.filter((w) => !seenBefore(w))];
  const rightOnes = new Set(order.slice(0, right));
  return Object.fromEntries(words.map((w) => [w, rightOnes.has(w) ? "right" : "wrong"] as [string, Result]));
}

export function buildSampleBackup(today: string): SpelljarBackup {
  const next = nextTestDate("Thursday", today);
  const T3 = addDays(next, -7), T2 = addDays(next, -14), T1 = addDays(next, -21);
  const B = [addDays(T1, -28), addDays(T1, -21), addDays(T1, -14)]; // earlier 1:1 checks
  const at = `${addDays(next, -30)}T09:00:00.000Z`;
  const klass: ClassInfo = {
    id: "class_sample", name: sample.class.name, yearGroup: sample.class.yearGroup, testDay: "Thursday", wordsPerTest: 20, secureAfter: 3,
    theme: "light", reduceMotion: false, moveUp: { kind: "allTen" }, createdAt: at,
  };
  const children: Child[] = sample.children.map((c) => ({ id: c.id, firstName: c.firstName, classId: klass.id, createdAt: at }));
  const sheets: MarkSheet[] = [];
  const testWords: Record<string, Record<string, string[]>> = { [T1]: {}, [T2]: {}, [T3]: {} };
  const put = (childId: string, testId: string, date: string, words: Record<string, Result>) => {
    const had = sheets.find((s) => s.childId === childId && s.testId === testId);
    if (had) Object.assign(had.words, words); else sheets.push({ childId, testId, date, words: { ...words }, updatedAt: `${date}T15:30:00.000Z` });
  };
  const sit = (childId: string, date: string, sets: [number, number][]) => {
    const words: Record<string, Result> = {};
    for (const [set, right] of sets) Object.assign(words, firstRight(set, right));
    put(childId, `test_${date}`, date, words);
    testWords[date][childId] = sets.flatMap(([set]) => wordsOfSet(set));
  };

  for (const c of sample.children) {
    const S = c.currentSet;
    const r = Math.min(9, c.rightOnCurrentSet); // ten right would already have moved the child up
    const moved = MOVED_T3.includes(c.firstName) ? 3 : MOVED_T2.includes(c.firstName) ? 2 : MOVED_T1.includes(c.firstName) ? 1 : 0;
    const secureBelow = moved ? S - 1 : S;
    for (const date of B) for (let set = 1; set < secureBelow; set++) put(c.id, `check-${date}`, date, firstRight(set, 10));
    if (moved) put(c.id, `check-${B[2]}`, B[2], firstRight(S - 1, 7));

    if (moved === 3) { sit(c.id, T1, [[S - 1, 7]]); sit(c.id, T2, [[S - 1, 8]]); sit(c.id, T3, [[S - 1, 10], [S, r]]); }
    else if (moved === 2) { sit(c.id, T1, [[S - 1, 8]]); sit(c.id, T2, [[S - 1, 10], [S, Math.max(0, r - 2)]]); sit(c.id, T3, [[S, r]]); }
    else if (moved === 1) { sit(c.id, T1, [[S - 1, 10], [S, Math.max(0, r - 3)]]); sit(c.id, T2, [[S, Math.max(0, r - 2)]]); sit(c.id, T3, [[S, r]]); }
    else if (c.flags.includes("noGain")) { for (const d of [T1, T2, T3]) sit(c.id, d, [[S, r]]); }
    else { sit(c.id, T2, [[S, Math.max(0, r - 2)]]); sit(c.id, T3, [[S, r]]); }

    // A word from an earlier, secure set spelt wrong in a 1:1 check: it has slipped.
    if (c.slippedInSet) { const d = addDays(T3, -2); put(c.id, `check-${d}`, d, { [wordsOfSet(c.slippedInSet)[3]]: "wrong" }); }
  }

  const tests: Test[] = [T1, T2, T3].map((date) => {
    const ids = children.map((c) => c.id).filter((id) => testWords[date][id]);
    return { id: `test_${date}`, classId: klass.id, date, status: "marked", absent: [], createdAt: `${addDays(date, -3)}T09:00:00.000Z`, printedAt: `${addDays(date, -1)}T09:00:00.000Z`, dictatedAt: `${date}T10:00:00.000Z`,
      groups: [{ id: `group_${date}`, title: "Whole class", whole: true, childIds: ids, words: Object.fromEntries(ids.map((id) => [id, testWords[date][id]])) }] };
  });

  return { app: "Spelljar", version: 1, exportedAt: at, class: klass, children, tests, sheets, wordOfDay: [] };
}
