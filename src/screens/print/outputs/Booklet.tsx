// Booklet builder: for each child, a cover and then the activities the teacher
// ticks, all on the same words. A4 pages in order, to staple down the left edge.
import { useMemo } from "react";
import { Choices } from "../Choices";
import { OutputFrame } from "../OutputFrame";
import { PaperLogo, Sheet } from "../paper";
import { ACTIVITIES, OUTPUT_INFO, bookletPlan, nameList, plural, weekOf } from "../printData";
import { PracticePageSheet } from "./PracticeSheets";
import type { OutputProps } from "./shared";

export function BookletBuilder({ ctx, onChange }: OutputProps) {
  const plan = useMemo(() => bookletPlan(ctx), [ctx]);
  const info = OUTPUT_INFO.booklet;
  if (!plan.ok) return <OutputFrame title={info.title} description={info.blurb} problem={plan.problem} />;
  const { booklets, activities, skipped } = plan;
  const top = `${ctx.state.klass?.name ?? ""} · ${weekOf(ctx.today)}`;
  const empty = booklets.length === 0 || activities.length === 0;
  const each = booklets[0] ? 1 + booklets[0].parts.length : 0;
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
      ) : booklets.map((b) => (
        <div className="pr-booklet" key={b.childId}>
          <Sheet className="pr-cover" label={`Booklet cover for ${b.name}`}>
            <div className="pr-doc-top"><PaperLogo className="pr-logo--lg" /><span className="muted">{top}</span></div>
            <div className="pr-cover-mid">
              {b.pill ? <span className="pr-ppill" data-band={b.band}>{b.pill}</span> : null}
              <h1 className="h">{b.possessive}<br />spelling booklet</h1>
              <p className="pr-cover-sub">{b.subtitle}</p>
            </div>
            <div className="pr-cover-box">
              <h2 className="h">My words</h2>
              <ul className="pr-cover-words">{b.words.map((w) => <li className="w" key={w}>{w}</li>)}</ul>
            </div>
            <div className="pr-cover-box">
              <h2 className="h">Inside</h2>
              <ol className="pr-cover-inside">
                {activities.map((a) => <li key={a}><span className="pr-tick pr-tick--sm" role="img" aria-label="tick box" />{ACTIVITIES.find((x) => x.id === a)!.label}</li>)}
              </ol>
            </div>
            <p className="pr-prac-foot muted">Grown-ups: a little and often works best. One activity a day is plenty. Thank you!</p>
          </Sheet>
          {b.parts.map(({ activity, page }) => <PracticePageSheet key={`${activity}-${page.part}`} activity={activity} page={page} top={top} />)}
        </div>
      ))}
    </OutputFrame>
  );
}
