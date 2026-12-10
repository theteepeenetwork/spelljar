// Small read-only helpers shared by Progress and the Child panel.
import { stoneKindFor, type StoneKind } from "../../components/ui";
import type { ChildProgress, SetProgress } from "../../data/rules";
import { FIRST_SET } from "../../data/wordLists";

export function listLabel(name: string): string { return name.replace(" words", ""); }
export function wordsSlipped(n: number): string { return n === 1 ? "one word slipped" : `${n} words slipped`; }

/** A set ahead of the child's own with only a word or two marked: those are words it shares with an
 *  earlier list, not a set the child was tested on. */
function strayOnly(s: SetProgress): boolean { return s.ok + s.notyet + s.slipped <= 2; }

/** What a stone says about one child's set: "secure", "6 of 10 right", "not started". */
export function setSaid(s: SetProgress, isCurrent: boolean, ahead = false): string {
  if (s.passed) return s.slipped > 0 ? `secure, ${wordsSlipped(s.slipped)}` : "secure";
  if (ahead && strayOnly(s)) return "not started";
  if (isCurrent && s.ok + s.notyet + s.slipped === 0) return "working on now, not tested yet";
  if (isCurrent || s.ok > 0) return `${s.ok} of ${s.words.length} right`;
  return "not started";
}
/** The current set always shows as "working on", even with nothing right yet. */
export function kindOf(s: SetProgress, isCurrent: boolean, ahead = false): StoneKind {
  if (!s.passed && ahead && strayOnly(s)) return "empty"; // a word shared with an earlier list does not start this set
  return !s.passed && isCurrent ? "partial" : stoneKindFor(s);
}
/** "Secure up to set 14, working on set 15" */
export function stripLabel(p: ChildProgress): string {
  const cur = p.currentSet;
  if (cur === null) return "All lists secure";
  return cur > FIRST_SET ? `Secure up to set ${cur - 1}, working on set ${cur}` : `Working on set ${cur}`;
}
