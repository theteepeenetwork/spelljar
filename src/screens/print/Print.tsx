// /print — the Print picker (S-Print-L, S-Print-P): the outputs in groups, each
// practice activity with its own card, and a booklet builder. On a laptop you choose one and its panel shows the choices; on a
// phone each row opens the output directly. Print never changes marks.
import { flashSheetCount, isStacked } from "./outputs/FlashCards";
import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronRightIcon, PrintIcon } from "../../components/Icon";
import { Page } from "../../components/Shell";
import { ButtonLink } from "../../components/ui";
import { useAppState, useClassProgress } from "../../data/app";
import { wordsOfTheWeek } from "../../data/selectors";
import type { Test } from "../../data/types";
import { longDate, schoolWeekMonday, shortDayDate, todayISO } from "../../lib/dates";
import { Choices } from "./Choices";
import {
  ACTIVITIES, OUTPUT_GROUPS, OUTPUT_INFO, activityFor, answerPlan, bookletPlan, checkPlan, flashPlan, outputHref, plural, practicePlan, recordPlan, scriptPlan,
  type OutputId, type PrintCtx, type Problem,
} from "./printData";
import "./paper.css";
import "./PrintOutput.css";
import "./Print.css";

// ---- thumbnails: a small picture of each page ---------------------------------
const WIDTHS = ["90%", "70%", "85%", "60%", "80%", "75%", "65%"];

function ThumbArt({ kind }: { kind: OutputId }) {
  switch (kind) {
    case "answer": return <>{[1, 2, 3, 4, 5, 6, 7].map((n) => <span className="pr-t-line" key={n}><span className="pr-t-n">{n}</span><span className="pr-t-rule" /></span>)}</>;
    case "script": return <>{WIDTHS.map((w, i) => <span className="pr-t-bar" key={i} style={{ width: w }} />)}</>;
    case "check": return <><span className="pr-t-flag" />{[1, 2, 3, 4, 5].map((n) => <span className="pr-t-bar" key={n} />)}</>;
    case "practice": return <>{[1, 2, 3, 4, 5].map((n) => <span className="pr-t-prac" key={n}><span /><span /></span>)}</>;
    case "trace": return <>{[1, 2, 3, 4, 5].map((n) => <span className="pr-t-trace" key={n}><span /><span /><span /></span>)}</>;
    case "missing": return <>{["55%", "40%", "65%", "45%", "60%"].map((w, i) => <span className="pr-t-gap" key={i} style={{ width: w }}><span /><span /><span /></span>)}</>;
    case "wordsearch": return <span className="pr-t-grid" data-n="6">{Array.from({ length: 36 }, (_, i) => <span key={i} data-on={i >= 13 && i <= 16 || i % 6 === 4 && i > 10} />)}</span>;
    case "sentences": return <>{[1, 2, 3].map((n) => <span className="pr-t-sent" key={n}><span /><span /><span /></span>)}</>;
    case "bingo": return <span className="pr-t-grid" data-n="3">{Array.from({ length: 9 }, (_, i) => <span key={i} />)}</span>;
    case "booklet": return <span className="pr-t-book"><span /><span /><span /></span>;
    case "cards": return <span className="pr-t-cards">{[1, 2, 3, 4, 5, 6].map((n) => <span key={n} />)}</span>;
    case "wotd": return <span className="pr-t-word w">because</span>;
    case "record": return <span className="pr-t-dots">{Array.from({ length: 25 }, (_, i) => <span key={i} data-on={i % 3 !== 0} />)}</span>;
  }
}
function Thumb({ kind, size = "m" }: { kind: OutputId; size?: "s" | "m" | "l" }) {
  return <span className="pr-thumb pr-paper" data-size={size} aria-hidden="true"><ThumbArt kind={kind} /></span>;
}

// ---- the panel for the chosen output -------------------------------------------
interface Summary { lead: ReactNode; detail: string; pages: number; test?: Test; problem?: Problem; preview?: ReactNode; }

function summarise(output: OutputId, ctx: PrintCtx): Summary {
  const bad = (problem: Problem): Summary => ({ lead: problem.title, detail: problem.body, pages: 0, problem });
  switch (output) {
    case "answer": {
      const p = answerPlan(ctx); if (!p.ok) return bad(p.problem);
      const first = p.sheets[0];
      return {
        lead: longDate(p.test.date), test: p.test, pages: p.pages,
        detail: `${plural(p.groups.length, "test")} · ${plural(p.sheets.length, "sheet")} · each child’s name and the date printed at the top`,
        preview: (
          <div className="pr-mini pr-paper" role="img" aria-label="Preview of an answer sheet">
            <span className="pr-mini-top"><span>{first.name}</span><span>{shortDayDate(p.test.date)}</span></span>
            {Array.from({ length: Math.min(14, first.lines) }, (_, i) => <span className="pr-mini-line" key={i}><span>{i + 1}</span><span /></span>)}
          </div>
        ),
      };
    }
    case "script": {
      const p = scriptPlan(ctx); if (!p.ok) return bad(p.problem);
      return { lead: longDate(p.test.date), test: p.test, pages: p.pages.length, detail: `${plural(p.sections.length, "list")} · each word with a sentence, in the order of the answer sheet` };
    }
    case "check": {
      const p = checkPlan(ctx); if (!p.ok) return bad(p.problem);
      return {
        lead: `Test on ${longDate(p.test.date)}`, test: p.test, pages: p.pages.length,
        detail: p.nobody ? "Nobody has a word marked wrong in this test." : `${plural(p.children, "pupil")} with a word to try again · only their own words, with lines to write on`,
      };
    }
    case "practice": case "trace": case "missing": case "wordsearch": case "sentences": case "bingo": {
      const activity = activityFor(output, ctx.params);
      const p = practicePlan(ctx, activity); if (!p.ok) return bad(p.problem);
      return {
        lead: p.one ? p.one.name : `Everyone · ${plural(p.children, "pupil")}`, pages: p.pages.length,
        detail: `${p.set !== null ? `Set ${p.set}` : "Focus words and slipped words, topped up from their set"} · ${ACTIVITIES.find((a) => a.id === activity)!.detail}`,
      };
    }
    case "booklet": {
      const p = bookletPlan(ctx); if (!p.ok) return bad(p.problem);
      const each = p.booklets[0]?.parts.length ?? 0;
      return {
        lead: p.one ? p.one.name : `Everyone · ${plural(p.booklets.length, "booklet")}`, pages: p.activities.length ? p.pages : 0,
        detail: p.activities.length ? `${plural(p.activities.length, "activity").replace("activitys", "activities")} on the same words · ${plural(each, "page")} each, to staple` : "Tick at least one activity to go inside.",
      };
    }
    case "cards": {
      const p = flashPlan(ctx); if (!p.ok) return bad(p.problem);
      return {
        lead: p.plain ? `Set ${p.set}, no names` : p.one ? p.one.name : `Everyone · ${plural(p.pages.length, "pupil")}`, pages: flashSheetCount(p.pages, isStacked(p, ctx.params)),
        detail: isStacked(p, ctx.params) ? "Stack and cut: a name card on top of each child’s pile · a pink ring marks a word to look at again" : "Ten cards to a page, one set each · a pink ring marks a word to look at again",
      };
    }
    case "wotd": {
      const words = wordsOfTheWeek(ctx.state, schoolWeekMonday(ctx.today)).days.filter((d) => d !== null);
      return {
        lead: words.length ? <span className="w pr-side-word">{words.map((d) => d.word).join(", ")}</span> : "No words yet", pages: Math.max(1, words.length),
        detail: words.length ? "A week of the class’s most commonly misspelled words · an A4 landscape poster for each day, Monday to Friday, printed in one go. You can swap any word or sentence before you print."
          : "No test has been marked yet. Open the posters and type the words you want.",
      };
    }
    case "record": {
      const p = recordPlan(ctx); if (!p.ok) return bad(p.problem);
      return { lead: ctx.state.klass?.name ?? "", pages: p.pages.length, detail: `${plural(p.children, "pupil")}, A to Z · current set, word counts and next step` };
    }
  }
}

export function Print() {
  const state = useAppState();
  const progress = useClassProgress();
  const today = todayISO();
  const [output, setOutput] = useState<OutputId>("answer");
  const [chosen, setChosen] = useState<Partial<Record<OutputId, URLSearchParams>>>({});
  const params = chosen[output];
  const ctx = useMemo<PrintCtx>(() => ({ state, progress, today, params: params ?? new URLSearchParams() }), [state, progress, today, params]);
  const sum = useMemo(() => summarise(output, ctx), [output, ctx]);
  const info = OUTPUT_INFO[output];

  return (
    <Page className="pr-page">
      <div className="pr-pick">
        <div className="pr-pick-head">
          <p className="pr-eyebrow h muted">Print</p>
          <h1 className="h"><span className="pr-wide">What do you need?</span><span className="pr-narrow">Print</span></h1>
        </div>

        {/* Laptop and tablet: choose one, then use the panel. */}
        <div className="pr-wide pr-groups">
          {OUTPUT_GROUPS.map((g) => (
            <section className="pr-group" key={g.title}>
              <h2 className="h">{g.title}</h2>
              <div className="pr-cards-grid">
                {g.ids.map((id) => (
                  <label className="pr-opt" key={id} data-selected={id === output}>
                    <Thumb kind={id} />
                    <span className="pr-opt-text"><span className="h">{OUTPUT_INFO[id].title}</span><span className="muted">{OUTPUT_INFO[id].blurb}</span></span>
                    <input type="radio" name="pr-out" checked={id === output} onChange={() => setOutput(id)} />
                  </label>
                ))}
              </div>
            </section>
          ))}
        </div>

        {/* Phone: each row opens the output. */}
        <div className="pr-narrow pr-list">
          {OUTPUT_GROUPS.map((g) => (
            <section className="pr-group" key={g.title}>
              <h2 className="h muted">{g.title}</h2>
              {g.ids.map((id) => (
                <Link className="pr-rowlink" key={id} to={`/print/${id}`}>
                  <Thumb kind={id} size="s" />
                  <span className="pr-opt-text"><span className="h">{OUTPUT_INFO[id].title}</span><span className="muted">{OUTPUT_INFO[id].blurb}</span></span>
                  <ChevronRightIcon size={18} />
                </Link>
              ))}
            </section>
          ))}
          <p className="pr-never muted">Printing never changes marks.</p>
        </div>
      </div>

      <aside className="pr-wide pr-side card" aria-label={`${info.title}: choices`}>
        <h2 className="h">{info.title}</h2>
        <div className="pr-side-top">
          {sum.preview ?? <Thumb kind={output} size="l" />}
          <div className="pr-side-sum" aria-live="polite">
            <span><b>{sum.lead}</b></span>
            <span className="muted">{sum.detail}</span>
          </div>
        </div>
        {sum.problem ? (
          <ButtonLink className="pr-side-go" to={sum.problem.to}>{sum.problem.linkLabel}</ButtonLink>
        ) : (
          <>
            <Choices output={output} ctx={ctx} test={sum.test} onChange={(next) => setChosen((c) => ({ ...c, [output]: next }))} />
            <ButtonLink className="pr-side-go" to={outputHref(output, ctx.params)}>
              <PrintIcon size={22} strokeWidth={2.4} />Preview and print<span className="sr-only">: {info.title}</span>
            </ButtonLink>
            <p className="pr-side-pages muted">{sum.pages > 0 ? `${plural(sum.pages, "page")} of A4. ` : ""}Printing never changes marks.</p>
          </>
        )}
      </aside>
    </Page>
  );
}
