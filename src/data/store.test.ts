import { describe, expect, it } from "vitest";
import { loadSampleClass } from "./app";
import { suggestTests, busiestWindow, wordsForChild } from "./planner";
import { computeChild, DEFAULT_RULES } from "./rules";
import { classProgress, displayNames, groupLabel, initialsOf, mostMissed, movedUpIn, shortName, summariseTest, wordsOfTheWeek } from "./selectors";
import { SpelljarStore, checkTestId, cleanNames, sheetKey } from "./store";
import { MemoryStore, type SyncRecord } from "./storage";
import { LAST_SET, wordsOfSet } from "./wordLists";
import sample from "../../data/sample-class.json";
import { bingoBoards, wordsearch } from "../screens/print/printData";

const TODAY = "2026-12-09"; // a Wednesday; the next test is Thursday 10 Dec
const clock = () => new Date("2026-12-09T09:00:00");
function fresh(kv = new MemoryStore()) { return { kv, store: new SpelljarStore(kv, clock) }; }

describe("store: local first", () => {
  it("starts empty, then holds a class of first names", () => {
    const { store } = fresh();
    expect(store.getState().klass).toBeNull();
    store.createClass({ name: "Year 3 Rowan", yearGroup: "Year 3", firstNames: ["Maya", "  Oliver ", "", "Sam", "Sam"] });
    const s = store.getState();
    expect(s.klass!.name).toBe("Year 3 Rowan");
    expect(s.children.map((c) => c.firstName)).toEqual(["Maya", "Oliver", "Sam", "Sam"]);
    expect([...displayNames(s.children).values()]).toEqual(["Maya", "Oliver", "Sam", "Sam 2"]);
    expect(classProgress(s).rows.every((r) => r.progress.currentSet === 1)).toBe(true); // everyone starts on set 1
  });

  it("writes every mark to the device the moment it is set, and reloads it", () => {
    const { kv, store } = fresh();
    store.createClass({ name: "C", yearGroup: "", firstNames: ["Maya"] });
    const id = store.getState().children[0].id;
    const test = store.createTests("2026-12-10", [{ title: "Whole class", whole: true, childIds: [id], words: { [id]: wordsOfSet(1) } }])!;
    store.setMark(test.id, id, "the", "right", test.date);
    expect(JSON.parse(kv.get(`spelljar/v1/sheet/${test.id}/${id}`)!).words).toEqual({ the: "right" });
    store.setMark(test.id, id, "and", "wrong", test.date);
    store.setMark(test.id, id, "the", null, test.date);
    const again = new SpelljarStore(kv, clock); // a new tab, or the app reopened offline
    expect(again.getState().sheets.get(sheetKey(test.id, id))!.words).toEqual({ and: "wrong" });
    store.setMark(test.id, id, "and", null, test.date);
    expect(kv.get(`spelljar/v1/sheet/${test.id}/${id}`)).toBeNull();
    expect(store.getState().sheets.size).toBe(0);
  });

  it("rest all right fills only the unmarked words", () => {
    const { store } = fresh();
    store.createClass({ name: "C", yearGroup: "", firstNames: ["Maya"] });
    const id = store.getState().children[0].id;
    const words = wordsOfSet(1);
    const test = store.createTests("2026-12-10", [{ title: "Whole class", whole: true, childIds: [id], words: { [id]: words } }])!;
    store.setMark(test.id, id, words[2], "wrong", test.date);
    store.markRestRight(test.id, id, words, test.date);
    const sheet = store.getState().sheets.get(sheetKey(test.id, id))!;
    expect(sheet.words[words[2]]).toBe("wrong");
    expect(Object.values(sheet.words).filter((r) => r === "right").length).toBe(9);
    const sum = summariseTest(store.getState(), store.getState().tests[0]);
    expect(sum.status).toBe("marked"); expect(sum.marked).toBe(1);
  });

  it("an absent child completes a test without marks", () => {
    const { store } = fresh();
    store.createClass({ name: "C", yearGroup: "", firstNames: ["Maya", "Noah"] });
    const [a, b] = store.getState().children.map((c) => c.id);
    const test = store.createTests("2026-12-10", [{ title: "Whole class", whole: true, childIds: [a, b], words: { [a]: wordsOfSet(1), [b]: wordsOfSet(1) } }])!;
    store.markRestRight(test.id, a, wordsOfSet(1), test.date);
    expect(summariseTest(store.getState(), store.getState().tests[0]).status).toBe("marking");
    store.setAbsent(test.id, b, true);
    const sum = summariseTest(store.getState(), store.getState().tests[0]);
    expect(sum.status).toBe("marked"); expect(sum.absent).toBe(1);
  });

  it("keeps a list of changed records for a sync adapter and clears it once they are sent", async () => {
    const { store } = fresh();
    store.createClass({ name: "C", yearGroup: "", firstNames: ["Maya"] });
    const id = store.getState().children[0].id;
    store.setMark(checkTestId(TODAY), id, "the", "right", TODAY);
    expect(store.getState().sync.status).toBe("local");
    expect(store.pendingRecords().map((r) => r.key).sort()).toEqual(["child:" + id, "class", `sheet:check-${TODAY}:${id}`].sort());
    const sent: SyncRecord[] = [];
    store.setSyncAdapter({ push: async (records) => { sent.push(...records); return records.map((r) => r.key); }, pull: async () => ({ records: [], cursor: "" }) });
    await store.flush(); await new Promise((r) => setTimeout(r, 0)); await store.flush();
    expect(sent.some((r) => r.key.startsWith("sheet:"))).toBe(true);
    expect(store.getState().sync).toEqual({ status: "synced", pending: 0 });
  });

  it("stays usable and keeps marks queued when the adapter is offline", async () => {
    const { kv, store } = fresh();
    store.createClass({ name: "C", yearGroup: "", firstNames: ["Maya"] });
    const id = store.getState().children[0].id;
    store.setSyncAdapter({ push: async () => { throw new Error("offline"); }, pull: async () => ({ records: [], cursor: "" }) });
    store.setMark(checkTestId(TODAY), id, "the", "right", TODAY);
    await new Promise((r) => setTimeout(r, 0));
    expect(store.getState().sync.status).toBe("offline");
    expect(new SpelljarStore(kv, clock).pendingRecords().length).toBe(3);
  });

  it("removing a pupil removes their marks; removing the class clears the device", () => {
    const { kv, store } = fresh();
    loadSampleClass(store, TODAY);
    const before = store.getState().sheets.size;
    store.removeChild("c01");
    expect([...store.getState().sheets.values()].some((s) => s.childId === "c01")).toBe(false);
    expect(store.getState().sheets.size).toBeLessThan(before);
    expect(store.getState().tests.every((t) => t.groups.every((g) => !g.childIds.includes("c01")))).toBe(true);
    store.removeClass();
    expect(store.getState().klass).toBeNull();
    expect(kv.keys().filter((k) => k.includes("/sheet/"))).toEqual([]);
  });

  it("downloads everything and restores it", () => {
    const { store } = fresh();
    loadSampleClass(store, TODAY);
    const copy = JSON.parse(JSON.stringify(store.exportAll()));
    const other = fresh().store; other.restore(copy);
    expect(other.getState().children.length).toBe(30);
    expect(other.getState().sheets.size).toBe(store.getState().sheets.size);
    expect(() => other.restore({ ...copy, app: "Nope" })).toThrow();
  });

  it("tidies pasted names", () => expect(cleanNames(["  Maya  ", "", "Sam   R"])).toEqual(["Maya", "Sam R"]));
  it("makes two-letter initials and truncates long names in rows", () => {
    expect(initialsOf("Maya")).toBe("Ma"); expect(initialsOf("Sam R")).toBe("SR"); expect(initialsOf("al")).toBe("Al");
    expect(shortName("Bartholomew-James")).toBe("Bartholomew-J…"); expect(shortName("Maya")).toBe("Maya");
  });
});

describe("sample class matches the designs", () => {
  const { store } = fresh();
  loadSampleClass(store, TODAY);
  const state = store.getState();
  const cp = classProgress(state);

  it("puts every child on the set the designs show", () => {
    for (const c of sample.children) {
      const row = cp.byId.get(c.id)!;
      expect([c.firstName, row.progress.currentSet]).toEqual([c.firstName, c.currentSet]);
      expect([c.firstName, row.progress.rightOnCurrentSet]).toEqual([c.firstName, Math.min(9, c.rightOnCurrentSet)]);
    }
  });
  it("flags the children the designs flag", () => {
    const names = (rows: typeof cp.rows) => rows.map((r) => r.name).sort();
    const flagged = (f: string) => sample.children.filter((c) => c.flags.includes(f)).map((c) => c.firstName).sort();
    expect(names(cp.noGain)).toEqual(flagged("noGain"));
    expect(names(cp.readyToRecheck)).toEqual(flagged("readyToRecheck"));
    expect(cp.movedUp.length).toBe(6);
    // every child with a slipped word in an earlier set is due a review
    expect(names(cp.reviewDue)).toEqual(sample.children.filter((c) => c.slippedInSet).map((c) => c.firstName).sort());
  });
  it("has three marked tests and next Thursday's tests planned", () => {
    const sums = state.tests.map((t) => summariseTest(state, t));
    expect(sums.map((s) => s.status)).toEqual(["marked", "marked", "marked", "planned"]);
    expect(state.tests[3].date).toBe("2026-12-10");
    expect(sums[3].of).toBe(30);
    // the cards on Home describe each group the way the planner did
    expect(sums[3].groups.map((g) => groupLabel(g))).toEqual(["Next 200 · sets 14–15", "Each child’s own set · 4 to 10", "Each child’s own set · 18 to 29", "Each child’s own set · 31 to 34"]);
    expect(movedUpIn(state, state.tests[2])).toBe(6);
    expect(movedUpIn(state, state.tests[1])).toBe(3);
    expect(movedUpIn(state, state.tests[0])).toBe(2);
    expect(cp.latest!.test.date).toBe("2026-12-03");
  });
  it("ranks the most often wrong words of the last marked test and picks a word of the day", () => {
    const missed = mostMissed(state, cp.latest!.test);
    expect(missed.length).toBe(5);
    expect(missed[0].wrong).toBeGreaterThanOrEqual(missed[4].wrong);
    expect(missed[0].of).toBeGreaterThanOrEqual(missed[0].wrong);
    // a week of posters: five different words, Monday to Friday, the most-missed first
    const MONDAY = "2026-12-07";
    const week = wordsOfTheWeek(state, MONDAY).days;
    expect(week.map((d) => d?.date)).toEqual(["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"]);
    expect(new Set(week.map((d) => d!.word)).size).toBe(5);
    expect(week.slice(0, 5).map((d) => d!.word)).toEqual(missed.map((m) => m.word));
    expect(week[0]).toMatchObject({ chosenFrom: "mostMissed", saved: false }); expect(week[0]!.sentence.length).toBeGreaterThan(5);
    // a word used in the last 4 weeks is skipped; the teacher's own choice for a day wins
    store.setWordOfDay({ classId: "class_sample", date: "2026-12-02", word: missed[0].word, sentence: "", chosenFrom: "mostMissed" });
    expect(wordsOfTheWeek(store.getState(), MONDAY).days[0]!.word).toBe(missed[1].word);
    store.setWordOfDay({ classId: "class_sample", date: "2026-12-09", word: "because", sentence: "I smiled because I was happy.", chosenFrom: "teacher" });
    const after = wordsOfTheWeek(store.getState(), MONDAY).days;
    expect(after[2]).toMatchObject({ word: "because", chosenFrom: "teacher", saved: true });
    expect(new Set(after.map((d) => d?.word)).size).toBe(5);
  });
});

describe("planner: suggested groups", () => {
  const { store } = fresh();
  loadSampleClass(store, TODAY, false);
  const rows = classProgress(store.getState()).rows;
  const kids = rows.map((r) => ({ id: r.child.id, name: r.name, progress: r.progress }));
  const plan = suggestTests(kids, { wordsPerTest: 20 });
  const names = (key: string) => plan.find((p) => p.key === key)!.names;

  it("finds the window of up to 7 sets holding the most children", () => {
    expect(busiestWindow(rows.map((r) => r.progress.currentSet!))).toEqual({ from: 11, to: 17, count: 16 });
    expect(busiestWindow([])).toBeNull();
    expect(busiestWindow([1, 1, 1])).toEqual({ from: 1, to: 1, count: 3 });
  });
  it("tests the whole-class window on its middle two sets", () => {
    const whole = plan[0];
    expect(whole).toMatchObject({ key: "whole", title: "Main group", whole: true, setFrom: 14, setTo: 15, label: "Next 200 · sets 14–15", ownSets: false });
    expect(whole.childIds.length).toBe(16);
    expect(whole.words[whole.childIds[0]].length).toBe(20);
  });
  it("groups everyone else by list and by side of the window; every child is in exactly one test", () => {
    expect(plan.map((p) => p.title)).toEqual(["Main group", "Group: First 100", "Group: sets 18–29", "Group: Year 3/4"]);
    expect(names("sun-below")).toEqual(["Kacper", "Tyler", "Reuben", "Alfie", "Charlie"]);
    expect(names("sky-above")).toEqual(["Freya", "Sophie", "Lily", "Zainab", "Aisha", "Isla"]);
    expect(names("plum-above")).toEqual(["Esme", "Arjun", "Amelia"]);
    expect(plan.flatMap((p) => p.childIds).sort()).toEqual(rows.map((r) => r.child.id).sort());
    expect(plan.find((p) => p.key === "sun-below")).toMatchObject({ ownSets: true, label: "Each child’s own set · 4 to 10" });
  });
  it("a group on its own sets gives each child their set; the last sets stay inside the lists", () => {
    const g = plan.find((p) => p.key === "sun-below")!;
    const kacper = rows.find((r) => r.name === "Kacper")!.child.id;
    expect(g.words[kacper].slice(0, 10)).toEqual(wordsOfSet(4));
    const amelia = rows.find((r) => r.name === "Amelia")!.child.id;
    expect(plan.find((p) => p.key === "plum-above")!.words[amelia].length).toBe(20);
    expect(plan.find((p) => p.key === "plum-above")!.setTo).toBeLessThanOrEqual(LAST_SET);
  });
  it("swaps up to 2 slipped words in for the last words of a child's list", () => {
    const harry = rows.find((r) => r.name === "Harry")!;
    const words = plan[0].words[harry.child.id];
    expect(words.length).toBe(20);
    expect(words[19]).toBe(wordsOfSet(8)[3]);
    expect(words.slice(0, 19)).toEqual([...wordsOfSet(14), ...wordsOfSet(15)].slice(0, 19));
    const p = computeChild("x", [], [], DEFAULT_RULES, null);
    expect(wordsForChild([1], { ...p, slippedWords: [{ word: "zzz1", set: 1, date: "" }, { word: "zzz2", set: 1, date: "" }, { word: "zzz3", set: 1, date: "" }] }, 10).slice(8)).toEqual(["zzz1", "zzz2"]);
  });
  it("10, 30 and 40 words change the number of sets; the start can be chosen", () => {
    expect(suggestTests(kids, { wordsPerTest: 10 })[0]).toMatchObject({ setFrom: 14, setTo: 14 });
    expect(suggestTests(kids, { wordsPerTest: 30 })[0]).toMatchObject({ setFrom: 13, setTo: 15 });
    expect(suggestTests(kids, { wordsPerTest: 40 })[0]).toMatchObject({ setFrom: 13, setTo: 16 });
    expect(suggestTests(kids, { wordsPerTest: 20, wholeStart: 12 })[0]).toMatchObject({ setFrom: 12, setTo: 13 });
  });
  it("a new class is one whole-class test on set 1", () => {
    const { store } = fresh();
    store.createClass({ name: "C", yearGroup: "", firstNames: ["A", "B", "C"] });
    const r = classProgress(store.getState()).rows.map((x) => ({ id: x.child.id, name: x.name, progress: x.progress }));
    const p = suggestTests(r, { wordsPerTest: 20 });
    expect(p.length).toBe(1);
    expect(p[0]).toMatchObject({ title: "Whole class", setFrom: 1, setTo: 2, why: "The class is working on set 1." });
  });
});

describe("robustness: what is on the device is never trusted blindly", () => {
  it("pasted names: one line splits on commas; several lines keep one pupil per line", () => {
    expect(cleanNames(["Ada, Ben; Cal\tDee"])).toEqual(["Ada", "Ben", "Cal", "Dee"]);
    expect(cleanNames(["1. Ada", "2) Ben", "3 - Cal", "4.Dee", "• eve"])).toEqual(["Ada", "Ben", "Cal", "Dee", "Eve"]);
    expect(cleanNames(["Mary\tSmith", "Tom\tJones"])).toEqual(["Mary Smith", "Tom Jones"]);
    expect(cleanNames(["Smith, Mary", "Jones, Tom"])).toEqual(["Mary Smith", "Tom Jones"]);
  });

  it("an older or damaged record opens with defaults instead of blanking the app", () => {
    const kv = new MemoryStore();
    kv.set("spelljar/v1/class", JSON.stringify({ id: "k", name: "Year 3 Rowan" }));
    kv.set("spelljar/v1/children", JSON.stringify([null, { id: "c1", firstName: "Ada" }, 7]));
    kv.set("spelljar/v1/tests", JSON.stringify([
      { id: "t1", date: "2026-12-10", groups: [{ id: "g1", title: "Whole class", childIds: ["c1"], words: { c1: ["cold"] } }] },
      { id: "t2", date: "2026-12-17", groups: [{ id: "g2", childIds: ["c1"] }] },
      { id: "t3", date: "soon", groups: [] },
    ]));
    kv.set("spelljar/v1/dirty", "{}");
    const s = new SpelljarStore(kv).getState();
    expect(s.klass).toMatchObject({ wordsPerTest: 20, secureAfter: 2, moveUp: { kind: "allTen" } });
    expect(s.children.map((c) => c.firstName)).toEqual(["Ada"]);
    expect(s.tests.map((t) => t.id)).toEqual(["t1"]);
    expect(s.tests[0].absent).toEqual([]);
    // Reading repairs nothing on the device: the saved record is as it was.
    expect(JSON.parse(kv.get("spelljar/v1/class")!)).toEqual({ id: "k", name: "Year 3 Rowan" });
  });
});

describe("practice activities", () => {
  const words = ["cold", "coming", "couldn't", "cried", "dark", "did", "didn't", "different", "dog", "door"];
  it("wordsearch: every word is in the grid, across or down, and a reprint is identical", () => {
    const ws = wordsearch(words, "c01");
    expect(ws.placed).toEqual(words);
    expect(ws.cells).toHaveLength(ws.size * ws.size);
    const rows = Array.from({ length: ws.size }, (_, r) => ws.cells.slice(r * ws.size, (r + 1) * ws.size).join(""));
    const cols = Array.from({ length: ws.size }, (_, c) => rows.map((r) => r[c]).join(""));
    for (const w of words) { const plain = w.replace(/[^a-z]/g, ""); expect([...rows, ...cols].some((line) => line.includes(plain))).toBe(true); }
    expect(wordsearch(words, "c01").cells).toEqual(ws.cells);
    expect(wordsearch(["extraordinarily", "cat"], "x").size).toBeGreaterThan(15);
  });
  it("bingo: two boards of nine from a set of ten, in different orders", () => {
    const { cols, boards } = bingoBoards(words, "c01");
    expect(cols).toBe(3);
    expect(boards.map((b) => b.length)).toEqual([9, 9]);
    expect(boards[0]).not.toEqual(boards[1]);
    expect(bingoBoards(words.slice(0, 6), "c01").boards[0]).toHaveLength(6);
  });
});
