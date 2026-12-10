// Booklet builder: for each child, the activities the teacher ticks, in order,
// all on the same words. No cover: every page already carries the child's name. A4 pages in order, to staple down the left edge.
import { useMemo } from "react";
import { Choices } from "../Choices";
import { OutputFrame } from "../OutputFrame";
import { OUTPUT_INFO, bookletPlan, nameList, plural, weekOf } from "../printData";
import { PracticePageSheet } from "./PracticeSheets";
import type { OutputProps } from "./shared";

export function BookletBuilder({ ctx, onChange }: OutputProps) {
  const plan = useMemo(() => bookletPlan(ctx), [ctx]);
  const info = OUTPUT_INFO.booklet;
  if (!plan.ok) return <OutputFrame title={info.title} description={info.blurb} problem={plan.problem} />;
  const { booklets, activities, skipped } = plan;
  const top = `${ctx.state.klass?.name ?? ""} · ${weekOf(ctx.today)}`;
  const empty = booklets.length === 0 || activities.length === 0;
  const each = booklets[0]?.parts.length ?? 0;
  return (
    <OutputFrame title={info.title} canPrint={!empty}
      description={empty ? info.blurb : <>{plan.one ? plan.one.name : plural(booklets.length, "booklet")} · {plural(each, "page")} each · {plural(plan.pages, "page")} of A4</>}
      choices={<Choices output="booklet" ctx={ctx} onChange={onChange} />}
      note={empty ? null : <>Print single-sided and staple each booklet down the left edge.{skipped.length ? ` Left out, with every list finished: ${nameList(skipped)}.` : ""}</>}>
      {empty ? (
        <div className="pr-msg card no-print">
          <h2 className="h">{activities.length === 0 ? "Choose at least one activity" : "Nothing to practise"}</h2>
          <p className="muted">{activities.length === 0 ? "Tick the activities you want inside the booklet." : "Everyone has finished every list. Choose a set under “Which words” to print it anyway."}</p>
        </div>
      ) : booklets.flatMap((b) => b.parts.map(({ activity, page }) => (
        // Sheets sit side by side in the preview, with no wrapper, so each one breaks to its own page when printed.
        <PracticePageSheet key={`${b.childId}-${activity}-${page.part}`} activity={activity} page={page} top={top} />
      )))}
    </OutputFrame>
  );
}
