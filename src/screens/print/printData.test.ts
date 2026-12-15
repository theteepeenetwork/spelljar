import { describe, expect, it } from "vitest";
import { classProgress } from "../../data/selectors";
import { SpelljarStore } from "../../data/store";
import { MemoryStore } from "../../data/storage";
import { wordsOfSet } from "../../data/wordLists";
import { flashPack, flashPlan, packWords, type PrintCtx } from "./printData";

const pack = (q: string) => flashPack(new URLSearchParams(q));

describe("flash cards: cards in a pack", () => {
  it("reads a whole number from 5 to 10 from the link, and anything else means ten", () => {
    expect([5, 6, 7, 8, 9, 10].map((n) => pack(`pack=${n}`))).toEqual([5, 6, 7, 8, 9, 10]);
    for (const q of ["", "pack=", "pack=4", "pack=11", "pack=0", "pack=-5", "pack=5.5", "pack=six", "pack=1e1x", "copies=2"]) expect(pack(q)).toBe(10);
  });

  const set1 = wordsOfSet(1);
  function ctxFor(query: string): { ctx: PrintCtx; maya: string; noah: string } {
    const store = new SpelljarStore(new MemoryStore(), () => new Date("2026-12-09T09:00:00"));
    store.createClass({ name: "C", yearGroup: "Year 2", firstNames: ["Maya", "Noah"] });
    const [maya, noah] = store.getState().children.map((c) => c.id);
    // Maya: word 8 right then wrong (slipped), word 2 wrong (not yet), words 1 and 4 right.
    const a = store.createTests("2026-12-01", [{ title: "Whole class", whole: true, childIds: [maya], words: { [maya]: set1 } }])!;
    for (const i of [0, 3, 7]) store.setMark(a.id, maya, set1[i], "right", a.date);
    const b = store.createTests("2026-12-08", [{ title: "Whole class", whole: true, childIds: [maya], words: { [maya]: set1 } }])!;
    store.setMark(b.id, maya, set1[7], "wrong", b.date);
    store.setMark(b.id, maya, set1[1], "wrong", b.date);
    const state = store.getState();
    return { ctx: { state, progress: classProgress(state), today: "2026-12-09", params: new URLSearchParams(query) }, maya, noah };
  }
  const wordsOf = (ctx: PrintCtx, key: string) => { const p = flashPlan(ctx); if (!p.ok) throw new Error(p.problem.title); return p.pages.find((x) => x.key === key)!.cards.map((c) => c.word); };

  it("gives a child with a slipped word that word, then the words not yet right, in set order", () => {
    const { ctx, maya } = ctxFor("pack=5");
    expect(set1).toHaveLength(10);
    // Slipped word 8; not yet word 2; then the untested words 3, 5 and 6. Words 1 and 4 (right) are left out.
    expect(wordsOf(ctx, maya)).toEqual([1, 2, 4, 5, 7].map((i) => set1[i]));
    const p = flashPlan(ctx); if (!p.ok) throw new Error();
    expect(p.pages[0].cards.filter((c) => c.again).map((c) => c.word)).toEqual([set1[7]]);
  });

  it("gives a child with no marks the first five words of their set", () => {
    const { ctx, noah } = ctxFor("pack=5");
    expect(wordsOf(ctx, noah)).toEqual(set1.slice(0, 5));
  });

  it("gives a plain set its first five words, and the whole set at ten", () => {
    expect(wordsOf(ctxFor("set=1&pack=5").ctx, "set-1")).toEqual(set1.slice(0, 5));
    expect(wordsOf(ctxFor("set=1").ctx, "set-1")).toEqual(set1);
  });

  it("leaves a pack of ten as the whole set, and never repeats a word", () => {
    const { ctx, maya } = ctxFor("");
    expect(wordsOf(ctx, maya)).toEqual(set1);
    for (let n = 5; n <= 10; n++) {
      const c = ctxFor(`pack=${n}`); const w = wordsOf(c.ctx, c.maya);
      expect(w).toHaveLength(n); expect(new Set(w).size).toBe(n);
    }
  });

  it("ranks secure words last", () => {
    const states = new Map([["a", "secure"], ["b", "correct"], ["c", "notyet"], ["d", "slipped"]] as const);
    expect(packWords(["a", "b", "c", "d", "e"], new Map(states), 4)).toEqual(["b", "c", "d", "e"]);
    expect(packWords(["a", "b", "c", "d", "e"], new Map(states), 2)).toEqual(["c", "d"]);
  });
});
