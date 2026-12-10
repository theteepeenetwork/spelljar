import { describe, expect, it } from "vitest";
import { DEFAULT_RULES, buildHistory, computeChild, nextStep, snapshotChild, wordState, type RulesConfig } from "./rules";
import { ALL_SETS, LAST_SET, LISTS, SET_COUNT, listOfSet, setsContaining, wordsOfSet } from "./wordLists";
import type { MarkSheet, Result, Test } from "./types";

const R: Result = "right", W: Result = "wrong";
const rules: RulesConfig = { secureAfter: 3, moveUp: { kind: "allTen" } };

let n = 0;
function sheet(date: string, words: Record<string, Result>, testId = `t-${date}`, childId = "c1"): MarkSheet {
  return { childId, testId, date, words, updatedAt: `${date}T10:00:${String(n++ % 60).padStart(2, "0")}Z` };
}
function all(set: number, r: Result): Record<string, Result> { return Object.fromEntries(wordsOfSet(set).map((w) => [w, r])); }
function test(date: string, sets: number[], childIds = ["c1"], absent: string[] = []): Test {
  const words = sets.flatMap(wordsOfSet);
  return { id: `t-${date}`, classId: "k", date, status: "marked", absent, createdAt: date,
    groups: [{ id: "g", title: "Whole class", whole: true, childIds, words: Object.fromEntries(childIds.map((c) => [c, words])) }] };
}

describe("word lists", () => {
  it("derives set counts from the data file, never 40", () => {
    expect(LISTS.map((l) => l.id)).toEqual(["first100", "next200", "y34"]);
    expect(LISTS[0].firstSet).toBe(1); expect(LISTS[0].lastSet).toBe(10);
    expect(LISTS[1].firstSet).toBe(11); expect(LISTS[1].lastSet).toBe(30);
    expect(LISTS[2].firstSet).toBe(31);
    expect(LISTS[2].lastSet).toBe(30 + Math.ceil(LISTS[2].wordCount / 10));
    expect(SET_COUNT).toBe(ALL_SETS.length);
    expect(LAST_SET).toBe(ALL_SETS[ALL_SETS.length - 1].set);
    expect(listOfSet(14).name).toBe("Next 200");
  });
  it("knows words that sit in two lists", () => {
    for (const w of ["different", "thought", "through"]) expect(setsContaining(w).length).toBe(2);
  });
});

describe("wordState", () => {
  it("not checked: no marks", () => expect(wordState([], 3)).toBe("unchecked"));
  it("correct: latest right, fewer than secureAfter in a row", () => {
    expect(wordState([R], 3)).toBe("correct");
    expect(wordState([R, R], 3)).toBe("correct");
    expect(wordState([R, R, W, R, R], 3)).toBe("correct");
  });
  it("secure: latest secureAfter marks all right", () => {
    expect(wordState([R, R, R], 3)).toBe("secure");
    expect(wordState([W, R, R, R], 3)).toBe("secure");
    expect(wordState([R, R], 2)).toBe("secure");
    expect(wordState([R, R, R], 4)).toBe("correct");
    expect(wordState([R, R, R, R], 4)).toBe("secure");
  });
  it("not yet: latest wrong, never right before", () => {
    expect(wordState([W], 3)).toBe("notyet");
    expect(wordState([W, W, W], 3)).toBe("notyet");
  });
  it("slipped: latest wrong, right at some earlier point", () => {
    expect(wordState([R, W], 3)).toBe("slipped");
    expect(wordState([R, R, R, W], 3)).toBe("slipped");
    expect(wordState([W, R, W, W], 3)).toBe("slipped");
  });
});

describe("secure after", () => {
  it("is twice by default", () => {
    expect(DEFAULT_RULES.secureAfter).toBe(2);
    expect(wordState(["right"], DEFAULT_RULES.secureAfter)).toBe("correct");
    expect(wordState(["right", "right"], DEFAULT_RULES.secureAfter)).toBe("secure");
  });
  it("once: the first right makes a word secure, and a later wrong makes it slipped", () => {
    expect(wordState(["right"], 1)).toBe("secure");
    expect(wordState(["wrong", "right"], 1)).toBe("secure");
    expect(wordState(["right", "wrong"], 1)).toBe("slipped");
    expect(wordState(["wrong"], 1)).toBe("notyet");
  });
});

describe("1:1 checks and class tests share one record", () => {
  const rules2: RulesConfig = { secureAfter: 2, moveUp: { kind: "allTen" } };
  const tests = [test("2026-12-03", [1])];
  it("a word wrong in the class test shows as not yet in the 1:1 check, and right there makes it correct", () => {
    const classTest = sheet("2026-12-03", { the: "wrong" });
    expect(snapshotChild("c1", [classTest], tests, rules2).states.get("the")).toBe("notyet");
    const check = sheet("2026-12-04", { the: "right" }, "check-2026-12-04");
    expect(snapshotChild("c1", [classTest, check], tests, rules2).states.get("the")).toBe("correct");
  });
  it("right in a 1:1 check and right again in a class test makes a word secure, in either order", () => {
    const check = sheet("2026-12-02", { the: "right" }, "check-2026-12-02");
    const classTest = sheet("2026-12-03", { the: "right" });
    expect(snapshotChild("c1", [check, classTest], tests, rules2).states.get("the")).toBe("secure");
    const later = sheet("2026-12-04", { and: "right" }, "check-2026-12-04");
    expect(snapshotChild("c1", [sheet("2026-12-03", { and: "right" }), later], tests, rules2).states.get("and")).toBe("secure");
  });
  it("a set finished in 1:1 checks moves the child on, so the next class test plans from the new set", () => {
    const a = sheet("2026-12-02", all(1, "right"), "check-2026-12-02"), b = sheet("2026-12-04", all(1, "right"), "check-2026-12-04");
    expect(snapshotChild("c1", [a, b], [], rules2).currentSet).toBe(2);
  });
  it("a word secure from class tests slips when it is wrong in a 1:1 check", () => {
    const s = [sheet("2026-12-01", { the: "right" }), sheet("2026-12-03", { the: "right" }), sheet("2026-12-05", { the: "wrong" }, "check-2026-12-05")];
    expect(snapshotChild("c1", s, tests, rules2).states.get("the")).toBe("slipped");
  });
});

describe("buildHistory", () => {
  it("orders marks oldest to newest whatever order they were saved in", () => {
    const h = buildHistory([sheet("2026-11-26", { the: W }), sheet("2026-11-19", { the: R })]);
    expect(h.get("the")!.map((e) => e.result)).toEqual([R, W]);
  });
  it("counts two marks on the same day once: secure needs different tests", () => {
    const sheets = [sheet("2026-12-01", { the: R }), sheet("2026-12-01", { the: R }, "check-2026-12-01"), sheet("2026-12-02", { the: R })];
    expect(buildHistory(sheets).get("the")!.length).toBe(2);
    expect(snapshotChild("c1", sheets, [], rules).states.get("the")).toBe("correct");
  });
  it("lets the later mark win on a shared day", () => {
    const sheets = [sheet("2026-12-01", { the: R }), sheet("2026-12-01", { the: W }, "check-2026-12-01")];
    expect(buildHistory(sheets).get("the")![0].result).toBe(W);
  });
  it("keeps one history per word across lists", () => {
    const sheets = [sheet("2026-12-01", { through: R }), sheet("2026-12-02", { through: R }), sheet("2026-12-03", { through: R })];
    const snap = snapshotChild("c1", sheets, [], rules);
    const [a, b] = setsContaining("through");
    expect(snap.sets.find((s) => s.set === a)!.words.find((w) => w.word === "through")!.state).toBe("secure");
    expect(snap.sets.find((s) => s.set === b)!.words.find((w) => w.word === "through")!.state).toBe("secure");
  });
  it("can leave one test out and stop at a date", () => {
    const sheets = [sheet("2026-12-01", { the: R }), sheet("2026-12-08", { the: W }, "check-2026-12-08")];
    expect(buildHistory(sheets, { excludeTestId: "check-2026-12-08" }).get("the")!.length).toBe(1);
    expect(buildHistory(sheets, { before: "2026-12-08" }).get("the")!.length).toBe(1);
    expect(buildHistory(sheets, { upTo: "2026-12-08" }).get("the")!.length).toBe(2);
  });
});

describe("current set", () => {
  it("everyone starts on set 1", () => expect(snapshotChild("c1", [], [], rules).currentSet).toBe(1));
  it("is the lowest set with a word that is not Correct or Secure", () => {
    const two = all(2, R); two[wordsOfSet(2)[4]] = W;
    const s = [sheet("2026-12-01", { ...all(1, R), ...two, ...all(3, R) })];
    expect(snapshotChild("c1", s, [], rules).currentSet).toBe(2);
    expect(snapshotChild("c1", [...s, sheet("2026-12-02", { [wordsOfSet(2)[4]]: R })], [], rules).currentSet).toBe(4);
  });
  it("a passed set stays passed: a slipped word does not send the child back", () => {
    const s = [sheet("2026-12-01", { ...all(1, R), ...all(2, R), ...all(3, R) }), sheet("2026-12-02", { [wordsOfSet(2)[4]]: W })];
    const snap = snapshotChild("c1", s, [], rules);
    expect(snap.currentSet).toBe(4);
    expect(snap.sets[1].slipped).toBe(1);
  });
  it("moves to the next list automatically and ends with all lists secure", () => {
    const first = Object.assign({}, ...LISTS[0].sets.map((x) => all(x.set, R)));
    expect(snapshotChild("c1", [sheet("2026-12-01", first)], [], rules).currentSet).toBe(11);
    const every = Object.assign({}, ...ALL_SETS.map((x) => all(x.set, R)));
    const done = computeChild("c1", [sheet("2026-12-01", every)], [], rules, null);
    expect(done.currentSet).toBeNull();
    expect(nextStep(done).text).toBe("All lists secure");
  });
  it("nine of ten moves a child up when that rule is chosen", () => {
    const nine = all(1, R); nine[wordsOfSet(1)[9]] = W;
    const s = [sheet("2026-12-01", nine)];
    expect(snapshotChild("c1", s, [], rules).currentSet).toBe(1);
    expect(snapshotChild("c1", s, [], { secureAfter: 3, moveUp: { kind: "nineOfTen" } }).currentSet).toBe(2);
  });
  it("18 of 20 on a test moves a child past both sets when the test-score rule is chosen", () => {
    const marks = { ...all(14, R), ...all(15, R) };
    marks[wordsOfSet(14)[0]] = W; marks[wordsOfSet(15)[3]] = W;
    const before = Object.assign({}, ...ALL_SETS.filter((x) => x.set < 14).map((x) => all(x.set, R)));
    const sheets = [sheet("2026-11-01", before, "hub-2026-11-01"), sheet("2026-12-03", marks)];
    const tests = [test("2026-12-03", [14, 15])];
    expect(snapshotChild("c1", sheets, tests, rules).currentSet).toBe(14);
    expect(snapshotChild("c1", sheets, tests, { secureAfter: 3, moveUp: { kind: "testScore", percent: 90 } }).currentSet).toBe(16);
    // 17 of 20 is not enough
    marks[wordsOfSet(15)[5]] = W;
    const sheets2 = [sheets[0], sheet("2026-12-03", marks)];
    expect(snapshotChild("c1", sheets2, tests, { secureAfter: 3, moveUp: { kind: "testScore", percent: 90 } }).currentSet).toBe(14);
  });
});

describe("child-level rules", () => {
  const below = (upto: number, date: string) => sheet(date, Object.assign({}, ...ALL_SETS.filter((x) => x.set < upto).map((x) => all(x.set, R))), `hub-${date}`);

  it("ready to re-check: 9 of the current set's words are right", () => {
    const nine = all(1, R); nine[wordsOfSet(1)[2]] = W;
    const p = computeChild("c1", [sheet("2026-12-01", nine)], [], rules, null);
    expect(p.flags.readyToRecheck).toBe(true);
    expect(p.rightOnCurrentSet).toBe(9);
    expect(nextStep(p).text).toBe("Re-check set 1");
    const eight = { ...nine, [wordsOfSet(1)[3]]: W };
    expect(computeChild("c1", [sheet("2026-12-01", eight)], [], rules, null).flags.readyToRecheck).toBe(false);
  });

  it("review due: a set below the current set has a slipped word", () => {
    const sheets = [below(12, "2026-10-01"), sheet("2026-12-03", { [wordsOfSet(8)[1]]: W, ...all(12, W) })];
    const p = computeChild("c1", sheets, [test("2026-12-03", [12])], rules, "2026-12-03");
    expect(p.currentSet).toBe(12);
    const q = p;
    expect(q.currentSet).toBe(12);
    expect(q.flags.reviewDue).toBe(true);
    expect(q.reviewSets).toEqual([8]);
    expect(nextStep(q).text).toBe("Review set 8: a word slipped");
    expect(q.slippedWords).toEqual([{ word: wordsOfSet(8)[1], set: 8, date: "2026-12-03" }]);
  });

  it("moved up: the current set rose in the latest marked test", () => {
    const sheets = [below(14, "2026-10-01"), sheet("2026-11-26", { ...all(14, W) }), sheet("2026-12-03", { ...all(14, R) })];
    const tests = [test("2026-11-26", [14]), test("2026-12-03", [14])];
    const p = computeChild("c1", sheets, tests, rules, "2026-12-03");
    expect(p.currentSet).toBe(15);
    expect(p.flags.movedUp).toBe(true);
    expect(p.movedFrom).toBe(14);
    // not if the child did not sit the latest test
    expect(computeChild("c1", sheets, tests, rules, "2026-12-10").flags.movedUp).toBe(false);
  });

  it("no gain: same current set across the last 3 marked tests", () => {
    const half = (d: string) => sheet(d, { ...all(13, W), [wordsOfSet(13)[0]]: R });
    const base = below(13, "2026-10-01");
    const dates = ["2026-11-19", "2026-11-26", "2026-12-03"];
    const tests = dates.map((d) => test(d, [13]));
    const p = computeChild("c1", [base, ...dates.map(half)], tests, rules, "2026-12-03");
    expect(p.currentSet).toBe(13);
    expect(p.flags.noGain).toBe(true);
    expect(nextStep(p).text).toBe("Same set 3 tests: try a 1:1");
    // two tests are not enough
    expect(computeChild("c1", [base, half(dates[1]), half(dates[2])], tests.slice(1), rules, "2026-12-03").flags.noGain).toBe(false);
  });

  it("no gain ignores tests the child was absent for", () => {
    const half = (d: string) => sheet(d, { ...all(13, W) });
    const base = below(13, "2026-10-01");
    const tests = [test("2026-11-19", [13]), test("2026-11-26", [13], ["c1"], ["c1"]), test("2026-12-03", [13])];
    const p = computeChild("c1", [base, half("2026-11-19"), half("2026-12-03")], tests, rules, "2026-12-03");
    expect(p.testsSat).toBe(2);
    expect(p.flags.noGain).toBe(false);
  });

  it("a child who moved up within the last 3 tests has gained", () => {
    const base = below(13, "2026-10-01");
    const sheets = [base, sheet("2026-11-19", all(13, R)), sheet("2026-11-26", all(14, W)), sheet("2026-12-03", all(14, W))];
    const tests = [test("2026-11-19", [13]), test("2026-11-26", [14]), test("2026-12-03", [14])];
    expect(computeChild("c1", sheets, tests, rules, "2026-12-03").flags.noGain).toBe(false);
  });

  it("focus words are the not-yet words on the current set; counts add up", () => {
    const marks = all(1, R); marks[wordsOfSet(1)[0]] = W; marks[wordsOfSet(1)[1]] = W;
    const p = computeChild("c1", [sheet("2026-12-01", marks)], [], rules, null);
    expect(p.focusWords).toEqual(wordsOfSet(1).slice(0, 2));
    expect(p.counts).toEqual({ secure: 0, correct: 8, slipped: 0, notyet: 2 });
    expect(nextStep(p).text).toBe("Set 1 · 8 of 10 right");
  });
});
