// 2. Dictation script: each word with its example sentence, in test order, one
// section per group (and per child or list where their words differ).
import { useEffect, useMemo } from "react";
import { store } from "../../../data/app";
import { summariseTest } from "../../../data/selectors";
import { longDate } from "../../../lib/dates";
import { Choices, hasChoices } from "../Choices";
import { OutputFrame } from "../OutputFrame";
import { PaperLogo, SentenceWithWord, Sheet } from "../paper";
import { OUTPUT_INFO, plural, scriptPlan } from "../printData";
import type { OutputProps } from "./shared";

export function DictationScript({ ctx, onChange }: OutputProps) {
  const plan = useMemo(() => scriptPlan(ctx), [ctx]);
  const title = OUTPUT_INFO.script.title;
  const test = plan.ok ? plan.test : null;
  // Opening the script on the day (or after) notes that the test has been dictated. It changes no marks.
  const dueId = test && ctx.today >= test.date && !test.dictatedAt && summariseTest(ctx.state, test).status === "planned" ? test.id : null;
  useEffect(() => { if (dueId) store.noteDictated(dueId); }, [dueId]);

  if (!plan.ok) return <OutputFrame title={title} description={OUTPUT_INFO.script.blurb} problem={plan.problem} />;
  const { pages, sections } = plan;
  const klass = ctx.state.klass?.name ?? "";
  return (
    <OutputFrame title={title}
      description={<>{longDate(plan.test.date)} · {plural(sections.length, "list")} · {plural(pages.length, "page")}</>}
      choices={hasChoices("script", ctx, plan.test) ? <Choices output="script" ctx={ctx} test={plan.test} onChange={onChange} /> : null}>
      {pages.map((blocks, i) => (
        <Sheet key={i} className="pr-doc" label={`Dictation script, page ${i + 1} of ${pages.length}`}>
          <div className="pr-doc-top"><PaperLogo /><span className="muted">{klass} · {longDate(plan.test.date)} · page {i + 1} of {pages.length}</span></div>
          {i === 0 ? (
            <div className="pr-doc-title">
              <h1 className="h">Dictation script</h1>
              <p>Say the word, read the sentence, then say the word again.{pages.some((pg) => pg.some((x) => x.kind === "row" && x.row.swaps.length > 0)) ? " A named word underneath is for the named child only: it replaces that number on their sheet, because it is a word that slipped." : ""}</p>
            </div>
          ) : null}
          {blocks.map((b, k) => b.kind === "head" ? (
            <div className="pr-scr-head" key={k}>
              <div className="pr-scr-head-top"><h2 className="h">{b.section.title}{b.continued ? " (continued)" : ""}</h2><span className="pr-ppill" data-band={b.section.band}>{b.section.label}</span></div>
              <p className="muted">{b.section.names}</p>
            </div>
          ) : (
            <div className="pr-scr-item" key={k}>
              <div className="pr-scr-row">
                <span className="pr-scr-n h">{b.row.n}</span>
                <span className="pr-scr-w w">{b.row.word}</span>
                <span className="pr-scr-s"><SentenceWithWord sentence={b.row.sentence} word={b.row.word} /></span>
              </div>
              {b.row.swaps.map((s) => (
                <div className="pr-scr-row pr-scr-swap" key={s.word}>
                  <span className="pr-scr-n" />
                  <span className="pr-scr-w w">{s.word}</span>
                  <span className="pr-scr-s"><SentenceWithWord sentence={s.sentence} word={s.word} /></span>
                  <span className="pr-scr-for">word {b.row.n} for {s.names}</span>
                </div>
              ))}
            </div>
          ))}
        </Sheet>
      ))}
    </OutputFrame>
  );
}
