import { describe, expect, it } from "vitest";
import { HUB_WORDS, firstNames, importHubClass, parseHubBackup } from "./hubImport";
import { classProgress } from "./selectors";
import { SpelljarStore } from "./store";
import { MemoryStore } from "./storage";
import { ALL_SETS, LISTS, isKnownWord } from "./wordLists";

const idx = (w: string) => HUB_WORDS.indexOf(w);
const marks = (words: string[], s: string) => Object.fromEntries(words.map((w) => [idx(w), { s, src: "manual" }]));

const backup = {
  _meta: { app: "Classroom Hub", ver: 2, activeClass: "default" },
  tp_classes: [{ id: "default", name: "3 Rowan", year: "Year 3" }, { id: "k2", name: "4 Oak", year: "Year 4" }],
  tp_roster: [
    { id: "p1", name: "Ava Bell", send: "EHCP", medical: true, medicalNotes: "private" },
    { id: "p2", name: "Ben Cross" }, { id: "p3", name: "Sam Reed" }, { id: "p4", name: "Sam Tully" },
  ],
  tp_hundred_words: {
    sessions: {
      "p1_2026-09-10": { pupilId: "p1", date: "2026-09-10", kind: "spelling", words: { ...marks(["the", "and", "a"], "c"), ...marks(["said"], "x"), [idx("to")]: { s: "?" } } },
      "p1_2026-11-26": { pupilId: "p1", date: "2026-11-26", words: { ...marks(["across", "after"], "c"), ...marks(["again"], "x") } },
      "p2_2026-11-26": { pupilId: "p2", date: "2026-11-26", words: marks(["across", "after", "again"], "c") },
      "gone_2026-11-26": { pupilId: "gone", date: "2026-11-26", words: marks(["the"], "c") },
      "p3_2026-11-27": { pupilId: "p3", date: "2026-11-27", words: { [idx("accident")]: { s: "c" }, 9999: { s: "c" } } },
    },
    tests: {
      t1: { date: "2026-11-26", title: "200 HFW 1–10", whole: true, words: ["across", "after", "again"].map(idx), pids: ["p1", "p2", "p3"], createdAt: 1 },
      t2: { date: "2026-12-10", title: "200 HFW 11–20", whole: false, words: ["air", "along"].map(idx), pids: ["p4"], createdAt: 2 },
    },
    settings: { main: { wholeN: 30 } }, plans: {}, practice: {},
  },
  "tp_roster::k2": [{ id: "q1", name: "Zed" }],
};

describe("Hub word order", () => {
  it("holds the same words as Spelljar apart from one known difference", () => {
    const sj = new Set(ALL_SETS.flatMap((s) => s.words));
    expect(HUB_WORDS.length).toBe(409);
    expect(HUB_WORDS.filter((w) => !sj.has(w))).toEqual([]);          // every Hub word exists in Spelljar
    expect([...sj].filter((w) => !HUB_WORDS.includes(w))).toEqual(["once"]); // the Hub's Next 200 repeats "one" where Spelljar has "once"
    expect(HUB_WORDS.slice(0, 100).slice().sort()).toEqual(LISTS[0].sets.flatMap((s) => s.words).sort());
  });
  it("is NOT in Spelljar's order, so marks must be filed by word, never by position", () => {
    const sj = ALL_SETS.flatMap((s) => s.words);
    expect(HUB_WORDS[23]).toBe("an"); expect(sj[23]).toBe("we");
    expect(HUB_WORDS[100]).toBe("across"); expect(sj[100]).toBe("water");
    expect(HUB_WORDS.every(isKnownWord)).toBe(true);
  });
});

describe("Hub import", () => {
  it("lists the classes in a backup and rejects other files", () => {
    const classes = parseHubBackup(backup);
    expect(classes.map((c) => [c.id, c.name, c.pupils.length, c.sessionCount])).toEqual([["default", "3 Rowan", 4, 5], ["k2", "4 Oak", 1, 0]]);
    expect(Object.keys(classes[0].pupils[0])).toEqual(["id", "name"]); // SEND and medical notes are never read
    expect(() => parseHubBackup({ hello: 1 })).toThrow(/class list/);
    expect(() => parseHubBackup([])).toThrow();
  });
  it("keeps first names only, with an initial for shared names", () => {
    expect(firstNames(["Ava Bell", "Sam Reed", "Sam Tully", "Cher"])).toEqual(["Ava", "Sam R", "Sam T", "Cher"]);
  });
  it("files each mark under its word and maps sessions to tests", () => {
    const { backup: b, report } = importHubClass(parseHubBackup(backup)[0], new Date("2026-12-09T09:00:00Z"));
    expect(b.class).toMatchObject({ name: "3 Rowan", yearGroup: "Year 3", wordsPerTest: 30 });
    expect(b.children.map((c) => c.firstName)).toEqual(["Ava", "Ben", "Sam R", "Sam T"]);
    expect(JSON.stringify(b)).not.toMatch(/Bell|EHCP|private/);
    const sheet = (child: string, testId: string) => b.sheets.find((s) => s.childId === child && s.testId === testId)!;
    expect(sheet("hub_p1", "hub-2026-09-10").words).toEqual({ the: "right", and: "right", a: "right", said: "wrong" });
    expect(sheet("hub_p1", "hubtest_2026-11-26").words).toEqual({ across: "right", after: "right", again: "wrong" });
    expect(b.tests.map((t) => [t.date, t.status, t.groups[0].title, t.groups[0].childIds])).toEqual([
      ["2026-11-26", "marked", "Whole class", ["hub_p1", "hub_p2", "hub_p3"]],
      ["2026-12-10", "planned", "Group test", ["hub_p4"]],
    ]);
    expect(b.tests[0].groups[0].words.hub_p1).toEqual(["across", "after", "again"]);
    expect(report).toMatchObject({ pupils: 4, marks: 11, testDays: 2, historyOnlySessions: 2, skippedUnsure: 1, skippedUnknownPupil: 1, skippedUnknownWord: 1 });
  });
  it("loads into the store and drives word states", () => {
    const store = new SpelljarStore(new MemoryStore());
    store.restore(importHubClass(parseHubBackup(backup)[0]).backup);
    const ava = classProgress(store.getState()).byId.get("hub_p1")!;
    expect(ava.progress.states.get("the")).toBe("correct");
    expect(ava.progress.states.get("said")).toBe("notyet");
    expect(ava.progress.states.get("again")).toBe("notyet");
    expect(ava.progress.testsSat).toBe(1);
  });
});
