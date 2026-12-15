// 5. Flash cards (S-PrintFlash): ten to an A4 page = one set, 2 x 5, dashed cut
// lines. A pink ring marks a word that child has slipped on.
// For several children the sheets are laid out to stack and cut, as on Classroom
// Hub: the first sheet is a name card for each child, and each child keeps the
// same place on every sheet, so one cut leaves a pile per child, name on top.
import { useMemo } from "react";
import { listOfSet } from "../../../data/wordLists";
import { Choices } from "../Choices";
import { OutputFrame } from "../OutputFrame";
import { PaperLogo, Sheet } from "../paper";
import { OUTPUT_INFO, flashCopies, flashPlan, nameList, plural, type FlashCard, type FlashPage } from "../printData";
import type { OutputProps } from "./shared";

function sizeFor(word: string): "m" | "s" | "xs" | undefined {
  const n = [...word].length;
  return n >= 13 ? "xs" : n >= 11 ? "s" : n >= 9 ? "m" : undefined;
}

const PER_SHEET = 10;
interface StackSheet { key: string; stack: number; sheet: number; of: number; cells: ({ cover: true; name: string; sub: string } | { cover: false; card: FlashCard } | null)[]; }

/** Stack and cut: up to ten children a stack; sheet 1 is their name cards, sheet n+1 holds card n of each. */
function stackSheets(pages: FlashPage[], names: Map<string, string>): { sheets: StackSheet[]; stacks: number } {
  const sheets: StackSheet[] = [];
  const stacks = Math.ceil(pages.length / PER_SHEET);
  for (let s = 0; s < stacks; s++) {
    const piles = pages.slice(s * PER_SHEET, (s + 1) * PER_SHEET);
    const depth = Math.max(0, ...piles.map((p) => p.cards.length));
    for (let n = 0; n <= depth; n++) {
      sheets.push({
        key: `stack-${s}-${n}`, stack: s + 1, sheet: n + 1, of: depth + 1,
        cells: Array.from({ length: PER_SHEET }, (_, k) => {
          const pile = piles[k]; if (!pile) return null;
          if (n === 0) return { cover: true as const, name: names.get(pile.key) ?? "", sub: `${plural(pile.cards.length, "flash card")}${stacks > 1 ? ` · stack ${s + 1}, pile ${k + 1}` : ""}` };
          const card = pile.cards[n - 1];
          return card ? { cover: false as const, card } : null;
        }),
      });
    }
  }
  return { sheets, stacks };
}

/**
 * More than one of each set. Stacked, a child's pile holds the set over and over
 * under the one name card; otherwise each page prints that many times, together.
 */
export function withCopies(pages: FlashPage[], copies: number, stacked: boolean): FlashPage[] {
  if (copies <= 1) return pages;
  const times = Array.from({ length: copies }, (_, i) => i);
  return stacked
    ? pages.map((p) => ({ ...p, cards: times.flatMap(() => p.cards) }))
    : pages.flatMap((p) => times.map((i) => ({ ...p, key: `${p.key}-${i}` })));
}

/** How many A4 sheets the cards print on, for the Print picker. */
export function flashSheetCount(pages: FlashPage[], stacked: boolean, copies = 1): number {
  const all = withCopies(pages, copies, stacked);
  return stacked ? stackSheets(all, new Map()).sheets.length : all.length;
}
export function isStacked(plan: { plain: boolean; one: unknown; pages: FlashPage[] }, params: URLSearchParams): boolean {
  return !plan.plain && !plan.one && plan.pages.length > 1 && params.get("layout") !== "pages";
}

function Card({ c }: { c: FlashCard }) {
  return (
    <div className="pr-card">
      <span className="pr-card-label">{c.label}</span>
      <span className="pr-card-word w" data-size={sizeFor(c.word)}>{c.word}</span>
      <span className="pr-card-dot" data-again={c.again} aria-hidden="true" />
      {c.again ? <span className="sr-only">: a word to look at again</span> : null}
    </div>
  );
}

export function FlashCards({ ctx, onChange }: OutputProps) {
  const plan = useMemo(() => flashPlan(ctx), [ctx]);
  const title = OUTPUT_INFO.cards.title;
  if (!plan.ok) return <OutputFrame title={title} description={OUTPUT_INFO.cards.blurb} problem={plan.problem} />;
  const { skipped, plain, set, one } = plan;
  const nobody = plan.pages.length === 0;
  // Several children: stack and cut, unless a page per child was chosen.
  const stacked = isStacked(plan, ctx.params);
  const copies = flashCopies(ctx.params);
  const pages = withCopies(plan.pages, copies, stacked);
  const names = new Map(ctx.progress.rows.map((r) => [r.child.id, r.name]));
  const { sheets, stacks } = stacked ? stackSheets(pages, names) : { sheets: [], stacks: 0 };
  const sheetCount = stacked ? sheets.length : pages.length;
  const skippedNote = skipped.length && !nobody ? `Left out, with every list finished: ${nameList(skipped)}.` : null;
  const stackNote = stacked ? `${plural(stacks, "stack")} of ${sheets[0]?.of ?? 0} sheets: a name card, then the words${copies > 1 ? `, ${copies} of each` : ""}. Print, keep each stack in order, square it and cut along the dashed lines. Each pile is one child’s cards with their name on top.` : null;
  const what = plain && set !== null ? `Set ${set} · ${listOfSet(set).name.replace(" words", "")}` : one ? `${one.name} · ${set !== null ? `set ${set}` : "their current set"}` : `${plural(plan.pages.length, "pupil")} · their current set`;
  return (
    <OutputFrame title={title} canPrint={!nobody}
      description={nobody ? OUTPUT_INFO.cards.blurb : <>{what}{copies > 1 ? ` · ${copies} of each set` : ""} · {plural(sheetCount, "page")}</>}
      choices={<Choices output="cards" ctx={ctx} onChange={onChange} />}
      note={stackNote || skippedNote ? <>{stackNote}{stackNote && skippedNote ? " " : ""}{skippedNote}</> : null}>
      {nobody ? (
        <div className="pr-msg card no-print">
          <h2 className="h">No cards to print</h2>
          <p className="muted">{one ? `${one.name} has finished every list.` : "Everyone has finished every list."} Choose a set under “Which words” to print it anyway.</p>
        </div>
      ) : stacked ? sheets.map((sh) => (
        <Sheet key={sh.key} className="pr-flash" label={`Flash cards: ${stacks > 1 ? `stack ${sh.stack}, ` : ""}sheet ${sh.sheet} of ${sh.of}${sh.sheet === 1 ? ", name cards" : ""}`}>
          <div className="pr-doc-top"><PaperLogo /><span className="muted">Flash cards · {stacks > 1 ? `stack ${sh.stack} · ` : ""}sheet {sh.sheet} of {sh.of} · stack in order, then cut</span></div>
          <div className="pr-cards">
            {sh.cells.map((cell, k) => cell === null ? <div className="pr-card" key={k} /> : cell.cover ? (
              <div className="pr-card pr-card-cover" key={k}>
                <span className="pr-card-frame">
                  <span className="h pr-card-name" data-size={[...cell.name].length > 9 ? "s" : undefined}>{cell.name}</span>
                  <span className="pr-card-sub">{cell.sub}</span>
                </span>
              </div>
            ) : <Card key={k} c={cell.card} />)}
          </div>
          <p className="pr-flash-foot muted">{sh.sheet === 1 ? "Name cards: this sheet goes on top of the stack." : "Pink ring: a word to look at again. Blue dot: this week’s set."}</p>
        </Sheet>
      )) : pages.map((p) => (
        <Sheet key={p.key} className="pr-flash" label={`Flash cards: ${p.cards[0]?.label ?? ""}${copies > 1 ? `, copy ${Number(p.key.slice(p.key.lastIndexOf("-") + 1)) + 1} of ${copies}` : ""}`}>
          <div className="pr-doc-top"><PaperLogo /><span className="muted">Flash cards · cut along the dashed lines</span></div>
          <div className="pr-cards">
            {p.cards.map((c) => <Card key={c.word} c={c} />)}
          </div>
          <p className="pr-flash-foot muted">{plain ? "Blue dot: a word from this set." : "Pink ring: a word to look at again. Blue dot: this week’s set."}</p>
        </Sheet>
      ))}
    </OutputFrame>
  );
}
