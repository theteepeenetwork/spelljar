// 4. Practice sheets (S-PrintPractice): look, say, cover, write, check with
// handwriting lines; missing letters; write a sentence. One per child.
import { useMemo } from "react";
import { Choices } from "../Choices";
import { OutputFrame } from "../OutputFrame";
import { PaperLogo, Sheet } from "../paper";
import { OUTPUT_INFO, nameList, plural, practicePlan, weekOf } from "../printData";
import { WordRows, type OutputProps } from "./shared";

export function PracticeSheets({ ctx, onChange }: OutputProps) {
  const plan = useMemo(() => practicePlan(ctx), [ctx]);
  const title = OUTPUT_INFO.practice.title;
  if (!plan.ok) return <OutputFrame title={title} description={OUTPUT_INFO.practice.blurb} problem={plan.problem} />;
  const { pages, children, skipped } = plan;
  const top = `${ctx.state.klass?.name ?? ""} · ${weekOf(ctx.today)}`;
  const nobody = pages.length === 0;
  return (
    <OutputFrame title={title} canPrint={!nobody}
      description={nobody ? OUTPUT_INFO.practice.blurb : <>{plan.one ? plan.one.name : plural(children, "child", "children")} · {plan.set !== null ? `set ${plan.set}` : "their own words"} · {plural(pages.length, "page")}</>}
      choices={<Choices output="practice" ctx={ctx} onChange={onChange} />}
      note={skipped.length && !nobody ? `Left out, with every list finished and nothing to look at again: ${nameList(skipped)}.` : null}>
      {nobody ? (
        <div className="pr-msg card no-print">
          <h2 className="h">Nothing to practise</h2>
          <p className="muted">{plan.one ? `${plan.one.name} has finished every list and has no word to look at again.` : "Everyone has finished every list."} Choose a set under “Which words” to print it anyway.</p>
        </div>
      ) : pages.map((p) => (
        <Sheet key={`${p.childId}-${p.part}`} className="pr-prac" label={`Practice sheet for ${p.name}${p.parts > 1 ? `, page ${p.part} of ${p.parts}` : ""}`}>
          <div className="pr-doc-top"><PaperLogo className="pr-logo--lg" /><span className="muted">{top}{p.parts > 1 ? ` · page ${p.part} of ${p.parts}` : ""}</span></div>
          <div className="pr-prac-title">
            <div>
              <h1 className="h">{p.possessive} spellings</h1>
              <p>{p.subtitle}</p>
            </div>
            {p.pill ? <span className="pr-ppill" data-band={p.band}>{p.pill}</span> : null}
          </div>
          <div className="pr-steps">
            <span data-step="1">1 Look and say</span><span aria-hidden="true">→</span>
            <span data-step="2">2 Cover and write</span><span aria-hidden="true">→</span>
            <span data-step="3">3 Check and tick</span>
          </div>
          <WordRows words={p.words.map((w) => w.word)} />
          <div className="pr-prac-boxes">
            <div className="pr-box">
              <h2 className="h">Missing letters</h2>
              {p.missing.map((m, i) => <span className="pr-missing w" key={i}>{m}</span>)}
            </div>
            <div className="pr-box pr-box--wide">
              <h2 className="h">Write a sentence with <span className="w">{p.sentenceWord}</span></h2>
              <div className="pr-hw" /><div className="pr-hw" />
            </div>
          </div>
          <p className="pr-prac-foot muted">Grown-ups: say each word, then let your child write it without looking. Thank you!</p>
        </Sheet>
      ))}
    </OutputFrame>
  );
}
