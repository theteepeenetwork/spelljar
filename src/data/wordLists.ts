// Word lists come from data/word-lists.json. Set counts are always derived
// from that file: never hard-code 40 (the draft Year 3/4 list makes 41).
import raw from "../../data/word-lists.json";
import sentencesRaw from "../../data/sentences.json";
import type { Band, ListId } from "./types";

export interface WordSet { set: number; words: string[]; listId: ListId; }
export interface WordList { id: ListId; name: string; band: Band; sets: WordSet[]; firstSet: number; lastSet: number; wordCount: number; }

export const LISTS: WordList[] = (raw.lists as { id: string; name: string; band: string; sets: { set: number; words: string[] }[] }[]).map((l) => {
  const sets = l.sets.map((s) => ({ set: s.set, words: s.words, listId: l.id as ListId }));
  return {
    id: l.id as ListId, name: l.name, band: l.band as Band, sets,
    firstSet: sets[0].set, lastSet: sets[sets.length - 1].set,
    wordCount: sets.reduce((n, s) => n + s.words.length, 0),
  };
});

export const ALL_SETS: WordSet[] = LISTS.flatMap((l) => l.sets);
export const SET_COUNT = ALL_SETS.length;
export const FIRST_SET = ALL_SETS[0].set;
export const LAST_SET = ALL_SETS[ALL_SETS.length - 1].set;

const bySet = new Map(ALL_SETS.map((s) => [s.set, s]));
const listById = new Map(LISTS.map((l) => [l.id, l]));
/** Every set a word appears in. A few words sit in two lists ("through", "thought", "different"). */
const setsOfWord = new Map<string, number[]>();
for (const s of ALL_SETS) for (const w of s.words) setsOfWord.set(w, [...(setsOfWord.get(w) ?? []), s.set]);

export function getSet(n: number): WordSet | undefined { return bySet.get(n); }
export function wordsOfSet(n: number): string[] { return bySet.get(n)?.words ?? []; }
export function getList(id: ListId): WordList { return listById.get(id)!; }
export function listOfSet(n: number): WordList {
  return LISTS.find((l) => n >= l.firstSet && n <= l.lastSet) ?? (n < FIRST_SET ? LISTS[0] : LISTS[LISTS.length - 1]);
}
export function bandOfSet(n: number): Band { return listOfSet(n).band; }
export function setsContaining(word: string): number[] { return setsOfWord.get(word) ?? []; }
export function isKnownWord(word: string): boolean { return setsOfWord.has(word); }

/** "sets 14–15", "set 14" */
export function setRangeLabel(from: number, to: number): string {
  return from === to ? `set ${from}` : `sets ${from}–${to}`;
}
/** "Next 200 · sets 11–30" */
export function listRangeLabel(l: WordList): string { return `${l.name} · ${setRangeLabel(l.firstSet, l.lastSet)}`; }

const SENTENCES = sentencesRaw.sentences as Record<string, string>;
/** An example sentence for the dictation script and the Word of the day poster. */
export function sentenceFor(word: string): string { return SENTENCES[word] ?? ""; }

/** Hub and pasted text may use curly apostrophes; the lists use straight ones. */
export function normaliseWord(word: string): string { return word.replace(/[‘’]/g, "'").trim(); }
