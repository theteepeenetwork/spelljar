// 1. Answer sheets: one per child, name + date + numbered lines, two to an A4
// page with a cut line between. The numbers match the marking screen.
import { useMemo, type CSSProperties } from "react";
import { store } from "../../../data/app";
import { longDate } from "../../../lib/dates";
import { Choices } from "../Choices";
import { OutputFrame } from "../OutputFrame";
import { Sheet } from "../paper";
import { OUTPUT_INFO, answerPlan, plural, type AnswerSheet } from "../printData";
import { chunk, type OutputProps } from "./shared";

/** Columns of ten on a half page (20 lines = two columns of ten); columns of twenty on a whole page. */
function shape(lines: number, perPage: 1 | 2): { cols: number; rows: number } {
  const cols = Math.max(1, Math.min(4, Math.ceil(lines / (perPage === 2 ? 10 : 20))));
  return { cols, rows: Math.max(1, Math.ceil(lines / cols)) };
}

function AnswerSheetView({ sheet, date, className, full }: { sheet: AnswerSheet; date: string; className: string; full: boolean }) {
  const { cols, rows } = shape(sheet.lines, full ? 1 : 2);
  return (
    <div className="pr-ans" data-full={full}>
      <div className="pr-ans-head">
        <span className="pr-ans-name"><span className="pr-ans-k">Name</span><span className="h">{sheet.name}</span></span>
        <span className="pr-ans-date">{longDate(date)}</span>
      </div>
      <div className="pr-ans-sub"><span>Spelling test · {plural(sheet.lines, "word")}</span><span>{className}</span></div>
      <ol className="pr-ans-lines" style={{ "--pr-cols": cols, "--pr-rows": rows } as CSSProperties}>
        {Array.from({ length: sheet.lines }, (_, i) => <li key={i}><span className="pr-ans-n h">{i + 1}</span><span className="pr-ans-rule" /></li>)}
      </ol>
    </div>
  );
}

export function AnswerSheets({ ctx, onChange }: OutputProps) {
  const plan = useMemo(() => answerPlan(ctx), [ctx]);
  const title = OUTPUT_INFO.answer.title;
  if (!plan.ok) return <OutputFrame title={title} description={OUTPUT_INFO.answer.blurb} problem={plan.problem} />;
  const { test, sheets, perPage, pages } = plan;
  const klass = ctx.state.klass?.name ?? "";
  return (
    <OutputFrame title={title}
      description={<>{longDate(test.date)} · {plural(sheets.length, "sheet")} · {plural(pages, "page")}</>}
      choices={<Choices output="answer" ctx={ctx} test={test} onChange={onChange} />}
      // Records only that the sheets were printed; it changes no marks.
      onBeforePrint={() => store.notePrinted(test.id)}>
      {chunk(sheets, perPage).map((page, i) => (
        <Sheet key={i} className="pr-ans-page" label={`Answer sheets, page ${i + 1} of ${pages}`}>
          {page.map((s) => <AnswerSheetView key={s.childId} sheet={s} date={test.date} className={klass} full={perPage === 1} />)}
        </Sheet>
      ))}
    </OutputFrame>
  );
}
