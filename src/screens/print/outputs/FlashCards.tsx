// 5. Flash cards (S-PrintFlash): ten to an A4 page = one set, 2 x 5, dashed cut
// lines. A pink ring marks a word that child has slipped on.
import { useMemo } from "react";
import { listOfSet } from "../../../data/wordLists";
import { Choices } from "../Choices";
import { OutputFrame } from "../OutputFrame";
import { PaperLogo, Sheet } from "../paper";
import { OUTPUT_INFO, flashPlan, nameList, plural } from "../printData";
import type { OutputProps } from "./shared";

function sizeFor(word: string): "m" | "s" | "xs" | undefined {
  const n = [...word].length;
  return n >= 13 ? "xs" : n >= 11 ? "s" : n >= 9 ? "m" : undefined;
}

export function FlashCards({ ctx, onChange }: OutputProps) {
  const plan = useMemo(() => flashPlan(ctx), [ctx]);
  const title = OUTPUT_INFO.cards.title;
  if (!plan.ok) return <OutputFrame title={title} description={OUTPUT_INFO.cards.blurb} problem={plan.problem} />;
  const { pages, skipped, plain, set, one } = plan;
  const nobody = pages.length === 0;
  const what = plain && set !== null ? `Set ${set} · ${listOfSet(set).name.replace(" words", "")}` : one ? `${one.name} · ${set !== null ? `set ${set}` : "their current set"}` : `${plural(pages.length, "child", "children")} · their current set`;
  return (
    <OutputFrame title={title} canPrint={!nobody}
      description={nobody ? OUTPUT_INFO.cards.blurb : <>{what} · {plural(pages.length, "page")}</>}
      choices={<Choices output="cards" ctx={ctx} onChange={onChange} />}
      note={skipped.length && !nobody ? `Left out, with every list finished: ${nameList(skipped)}.` : null}>
      {nobody ? (
        <div className="pr-msg card no-print">
          <h2 className="h">No cards to print</h2>
          <p className="muted">{one ? `${one.name} has finished every list.` : "Everyone has finished every list."} Choose a set under “Which words” to print it anyway.</p>
        </div>
      ) : pages.map((p) => (
        <Sheet key={p.key} className="pr-flash" label={`Flash cards: ${p.cards[0]?.label ?? ""}`}>
          <div className="pr-doc-top"><PaperLogo /><span className="muted">Flash cards · cut along the dashed lines</span></div>
          <div className="pr-cards">
            {p.cards.map((c) => (
              <div className="pr-card" key={c.word}>
                <span className="pr-card-label">{c.label}</span>
                <span className="pr-card-word w" data-size={sizeFor(c.word)}>{c.word}</span>
                <span className="pr-card-dot" data-again={c.again} aria-hidden="true" />
                {c.again ? <span className="sr-only">: a word to look at again</span> : null}
              </div>
            ))}
          </div>
          <p className="pr-flash-foot muted">{plain ? "Blue dot: a word from this set." : "Pink ring: a word to look at again. Blue dot: this week’s set."}</p>
        </Sheet>
      ))}
    </OutputFrame>
  );
}
