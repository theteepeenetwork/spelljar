// One-off import of a class's roster and spelling marks from a Classroom Hub
// backup file (SPEC §10.3). Shapes: reports repo, docs/CONTRACT.md,
// "Spellings (Hundred Words)".
//
// Hub marks are keyed by a permanent word index (0–99 First 100, 100–299
// Next 200, 300+ Year 3/4). The Hub's word ORDER is not Spelljar's (its Next
// 200 and Year 3/4 lists are alphabetical), so an index is never treated as a
// position in Spelljar's lists: it is looked up in a frozen copy of the Hub's
// own list (data/hub-word-index.json) and the mark is filed under that word.
import hubIndex from "../../data/hub-word-index.json";
import type { SpelljarBackup } from "./store";
import type { Child, ClassInfo, MarkSheet, Result, Test, TestGroup, WordsPerTest } from "./types";
import { isKnownWord, normaliseWord } from "./wordLists";

export const HUB_WORDS: string[] = hubIndex.words;

interface HubSession { pupilId?: string; date?: string; words?: Record<string, { s?: string }>; updatedAt?: unknown; }
interface HubTest { date?: string; title?: string; whole?: boolean; words?: number[]; pids?: string[]; createdAt?: unknown; }
interface HubSpellings { sessions?: Record<string, HubSession>; tests?: Record<string, HubTest>; settings?: { main?: { className?: string; wholeN?: number } }; }

export interface HubClass {
  id: string;
  name: string;
  year: string;
  pupils: { id: string; name: string }[];
  spellings: HubSpellings | null;
  sessionCount: number;
}

const SEP = "::";

/** Reads a Classroom Hub backup and lists the classes in it. Throws a plain-English error if it is not one. */
export function parseHubBackup(json: unknown): HubClass[] {
  if (!json || typeof json !== "object" || Array.isArray(json)) throw new Error("That file is not a Classroom Hub backup.");
  const d = json as Record<string, unknown>;
  const keys = Object.keys(d);
  if (!keys.some((k) => k.split(SEP)[0] === "tp_roster")) throw new Error("That file has no class list in it. Choose a Classroom Hub backup (classroom-hub-backup-….json).");
  const registry = Array.isArray(d.tp_classes) ? (d.tp_classes as { id?: string; name?: string; year?: string }[]) : [];
  const ids = new Set<string>();
  for (const k of keys) { const [base, id] = k.split(SEP); if (base === "tp_roster" || base === "tp_hundred_words") ids.add(id ?? "default"); }
  const out: HubClass[] = [];
  for (const id of ids) {
    const suffix = id === "default" ? "" : SEP + id;
    const roster = d["tp_roster" + suffix];
    const pupils = (Array.isArray(roster) ? roster : []).filter((p): p is { id: string; name: string } => !!p && typeof p.id === "string" && typeof p.name === "string" && p.name.trim() !== "")
      .map((p) => ({ id: p.id, name: p.name })); // nothing else from the Hub's pupil record is read
    const sp = d["tp_hundred_words" + suffix];
    const spellings = sp && typeof sp === "object" ? (sp as HubSpellings) : null;
    const meta = registry.find((c) => c && c.id === id);
    if (pupils.length === 0 && !spellings) continue;
    out.push({ id, name: (meta?.name || spellings?.settings?.main?.className || "My class").trim(), year: (meta?.year || "").trim(), pupils, spellings, sessionCount: Object.keys(spellings?.sessions ?? {}).length });
  }
  return out;
}

export interface HubImportReport {
  pupils: number;
  marks: number;
  testDays: number;
  /** Sessions kept as mark history only, because the Hub has no saved test for that child and date. */
  historyOnlySessions: number;
  skippedUnsure: number;          // marks saved as "?" in the Hub
  skippedUnknownPupil: number;    // sessions for a pupil no longer on the class list
  skippedUnknownWord: number;     // word indices this version does not know
  notes: string[];
}

/** First names only: the surname is dropped, or kept as one initial where two pupils share a first name. */
export function firstNames(fullNames: string[]): string[] {
  const parts = fullNames.map((n) => n.trim().split(/\s+/));
  const count = new Map<string, number>();
  for (const p of parts) count.set(p[0].toLowerCase(), (count.get(p[0].toLowerCase()) ?? 0) + 1);
  return parts.map((p) => ((count.get(p[0].toLowerCase()) ?? 0) > 1 && p.length > 1 ? `${p[0]} ${p[p.length - 1].charAt(0).toUpperCase()}` : p[0]));
}

function hubWord(index: number | string): string | null {
  const i = Number(index);
  if (!Number.isInteger(i) || i < 0 || i >= HUB_WORDS.length) return null;
  const w = normaliseWord(HUB_WORDS[i]);
  return isKnownWord(w) ? w : null;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Turns one Hub class into a Spelljar download that `store.restore()` can load. */
export function importHubClass(hub: HubClass, now: Date = new Date()): { backup: SpelljarBackup; report: HubImportReport } {
  const at = now.toISOString();
  const report: HubImportReport = { pupils: 0, marks: 0, testDays: 0, historyOnlySessions: 0, skippedUnsure: 0, skippedUnknownPupil: 0, skippedUnknownWord: 0, notes: [] };
  const wholeN = hub.spellings?.settings?.main?.wholeN;
  const klass: ClassInfo = {
    id: `class_hub_${hub.id}`, name: hub.name, yearGroup: hub.year, testDay: "Thursday",
    wordsPerTest: ([10, 20, 30, 40] as number[]).includes(wholeN ?? 0) ? (wholeN as WordsPerTest) : 20,
    secureAfter: 2, theme: "light", reduceMotion: false, moveUp: { kind: "allTen" }, createdAt: at,
  };
  const names = firstNames(hub.pupils.map((p) => p.name));
  const children: Child[] = hub.pupils.map((p, i) => ({ id: `hub_${p.id}`, firstName: names[i], classId: klass.id, createdAt: at }));
  const childOf = new Map(hub.pupils.map((p) => [p.id, `hub_${p.id}`]));
  report.pupils = children.length;

  // Hub tests -> one Spelljar test per date, one group per Hub test.
  const byDate = new Map<string, Test>();
  const hubTests = Object.entries(hub.spellings?.tests ?? {}).filter(([, t]) => t && ISO.test(t.date ?? "") && Array.isArray(t.words) && Array.isArray(t.pids))
    .sort((a, b) => String(a[1].date).localeCompare(String(b[1].date)));
  for (const [id, t] of hubTests) {
    const words = (t.words ?? []).map(hubWord).filter((w): w is string => !!w);
    let test = byDate.get(t.date!);
    if (!test) byDate.set(t.date!, (test = { id: `hubtest_${t.date}`, classId: klass.id, date: t.date!, groups: [], status: "planned", absent: [], createdAt: at }));
    const taken = new Set(test.groups.flatMap((g) => g.childIds)); // a child sits one group per day
    const ids = (t.pids ?? []).map((p) => childOf.get(p)).filter((c): c is string => !!c && !taken.has(c));
    if (ids.length === 0 || words.length === 0) continue;
    const group: TestGroup = { id: `hubgroup_${id}`, title: t.whole ? "Whole class" : "Group test", whole: !!t.whole, childIds: ids, words: Object.fromEntries(ids.map((c) => [c, words])) };
    test.groups.push(group);
  }
  const tests = [...byDate.values()].filter((t) => t.groups.length > 0);

  // Hub sessions -> mark sheets.
  const sheets: MarkSheet[] = [];
  for (const s of Object.values(hub.spellings?.sessions ?? {})) {
    if (!s || !ISO.test(s.date ?? "") || !s.words) continue;
    const childId = childOf.get(s.pupilId ?? "");
    if (!childId) { report.skippedUnknownPupil++; continue; }
    const words: Record<string, Result> = {};
    for (const [index, m] of Object.entries(s.words)) {
      const w = hubWord(index);
      if (!w) { report.skippedUnknownWord++; continue; }
      if (m?.s === "c") words[w] = "right"; else if (m?.s === "x") words[w] = "wrong"; else { report.skippedUnsure++; continue; }
    }
    const n = Object.keys(words).length; if (n === 0) continue;
    const test = tests.find((t) => t.date === s.date && t.groups.some((g) => g.childIds.includes(childId)));
    if (!test) report.historyOnlySessions++;
    sheets.push({ childId, testId: test ? test.id : `hub-${s.date}`, date: s.date!, words, updatedAt: typeof s.updatedAt === "string" ? s.updatedAt : at });
    report.marks += n;
  }
  for (const t of tests) if (sheets.some((s) => s.testId === t.id)) t.status = "marked";
  report.testDays = tests.length;

  report.notes.push("First names only were brought across. Surnames and everything else on the Hub’s pupil records were left behind.");
  if (report.historyOnlySessions) report.notes.push(`${report.historyOnlySessions} sets of marks had no saved test in the Hub (1:1 checks and older tests). They count towards each word’s state but are not listed under Earlier tests.`);
  if (report.skippedUnsure) report.notes.push(`${report.skippedUnsure} marks saved as “not sure” in the Hub were left out.`);
  if (report.skippedUnknownPupil) report.notes.push(`${report.skippedUnknownPupil} sets of marks belonged to pupils no longer on the class list and were left out.`);
  if (report.skippedUnknownWord) report.notes.push(`${report.skippedUnknownWord} marks were for words Spelljar does not have and were left out.`);
  report.notes.push("Spelljar’s sets of ten are in a different order from the Hub’s, so a child’s set number may not match the Hub. Every mark is on the right word.");

  return { backup: { app: "Spelljar", version: 1, exportedAt: at, class: klass, children, tests, sheets, wordOfDay: [] }, report };
}
