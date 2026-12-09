// 3. Targeted check sheets: for a marked test, one per child, listing only the
// words that child got wrong, with lines to try again. Children with none are skipped.
import { useMemo } from "react";
import { longDate } from "../../../lib/dates";
import { Choices } from "../Choices";
import { OutputFrame } from "../OutputFrame";
import { PaperLogo, Sheet } from "../paper";
import { OUTPUT_INFO, checkPlan, plural, possessive } from "../printData";
import { WordRows, type OutputProps } from "./shared";

export function CheckSheets({ ctx, onChange }: OutputProps) {
  const plan = useMemo(() => checkPlan(ctx), [ctx]);
  const title = OUTPUT_INFO.check.title;
  if (!plan.ok) return <OutputFrame title={title} description={OUTPUT_INFO.check.blurb} problem={plan.problem} />;
  const { test, pages, children, nobody } = plan;
  const klass = ctx.state.klass?.name ?? "";
  const who = ctx.params.get("pupil") ? ctx.progress.byId.get(ctx.params.get("pupil")!)?.name : null;
  return (
    <OutputFrame title={title} canPrint={!nobody}
      description={nobody ? <>Test on {longDate(test.date)}</> : <>Test on {longDate(test.date)} · {plural(children, "child", "children")} · {plural(pages.length, "page")}</>}
      choices={<Choices output="check" ctx={ctx} test={test} onChange={onChange} />}
      note={nobody ? null : "Children with five words or fewer get a half-page slip. Children with nothing wrong are left out."}>
      {nobody ? (
        <div className="pr-msg card no-print">
          <h2 className="h">Nothing to try again</h2>
          <p className="muted">{who ? `${who} has no words marked wrong in this test.` : "No child has a word marked wrong in this test."}</p>
        </div>
      ) : pages.map((page, i) => (
        <Sheet key={i} className="pr-chk-page" label={`Targeted check sheets, page ${i + 1} of ${pages.length}`}>
          {page.map((s) => (
            <div className="pr-chk" data-half={s.half} key={`${s.childId}-${s.part}`}>
              <div className="pr-doc-top"><PaperLogo /><span className="muted">{klass} · from the test on {longDate(test.date)}{s.parts > 1 ? ` · sheet ${s.part} of ${s.parts}` : ""}</span></div>
              <div className="pr-chk-title">
                <h1 className="h">{possessive(s.name)} words to try again</h1>
                <p>Look at the word. Cover it. Write it. Check it.</p>
              </div>
              <WordRows words={s.words} />
            </div>
          ))}
        </Sheet>
      ))}
    </OutputFrame>
  );
}
