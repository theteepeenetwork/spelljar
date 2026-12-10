// 7. Class record: one row per child, alphabetical, for the teacher's files.
// No artboard exists: it is plain and matches the other printed pages.
import { useMemo } from "react";
import { fullDate } from "../../../lib/dates";
import { OutputFrame } from "../OutputFrame";
import { PaperLogo, Sheet } from "../paper";
import { OUTPUT_INFO, plural, recordPlan } from "../printData";
import type { OutputProps } from "./shared";

export function ClassRecord({ ctx }: OutputProps) {
  const plan = useMemo(() => recordPlan(ctx), [ctx]);
  const title = OUTPUT_INFO.record.title;
  if (!plan.ok) return <OutputFrame title={title} description={OUTPUT_INFO.record.blurb} problem={plan.problem} />;
  const { pages, children } = plan;
  const klass = ctx.state.klass;
  const latest = ctx.progress.latest;
  return (
    <OutputFrame title={title} description={<>{plural(children, "pupil")} · {plural(pages.length, "page")}</>}>
      {pages.map((rows, i) => (
        <Sheet key={i} className="pr-doc pr-rec" label={`Class record, page ${i + 1} of ${pages.length}`}>
          <div className="pr-doc-top"><PaperLogo /><span className="muted">{klass?.name} · {fullDate(ctx.today)} · page {i + 1} of {pages.length}</span></div>
          {i === 0 ? (
            <div className="pr-doc-title">
              <h1 className="h">Class record</h1>
              <p>{klass?.name}{klass?.yearGroup ? ` · ${klass.yearGroup}` : ""} · {plural(children, "pupil")} · {latest ? `marks up to ${fullDate(latest.test.date)}` : "no test marked yet"}</p>
            </div>
          ) : null}
          <table className="pr-rec-table">
            <thead>
              <tr>
                <th scope="col">Name</th><th scope="col">Set</th><th scope="col">List</th>
                <th scope="col" className="pr-num">Secure</th><th scope="col" className="pr-num">Right last time</th><th scope="col" className="pr-num">Slipped</th>
                <th scope="col">Next step</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.childId}>
                  <th scope="row">{r.name}</th><td>{r.set}</td><td>{r.list}</td>
                  <td className="pr-num">{r.secure}</td><td className="pr-num">{r.correct}</td><td className="pr-num">{r.slipped}</td>
                  <td>{r.next}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {i === pages.length - 1 ? <p className="pr-rec-foot muted">Secure: right {(klass?.secureAfter ?? 2) === 1 ? "once" : (klass?.secureAfter ?? 2) === 2 ? "twice in a row" : `${klass?.secureAfter} times in a row`}. Right last time: right the last time the word was tested. Slipped: right before, wrong last time.</p> : null}
        </Sheet>
      ))}
    </OutputFrame>
  );
}
