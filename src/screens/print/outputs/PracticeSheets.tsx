// 4. Practice sheets (S-PrintPractice): look, say, cover, write, check with
// handwriting lines; missing letters; write a sentence. One per child.
// The "Activity" choice swaps the body for missing letters, a wordsearch,
// sentences or bingo boards, on the same header and footer.
import { useMemo } from "react";
import { Choices } from "../Choices";
import { OutputFrame } from "../OutputFrame";
import { HandLine, PaperLogo, Sheet } from "../paper";
import { ACTIVITIES, OUTPUT_INFO, activityFor, outputOfActivity, bingoBoards, missingLetters, nameList, plural, practicePlan, seeded, shuffled, weekOf, wordsearch, type Activity, type PracticeOutput, type PracticePage } from "../printData";
import { WordRows, type OutputProps } from "./shared";

export function PracticeSheets({ ctx, onChange, output = "practice" }: OutputProps & { output?: PracticeOutput }) {
  const activity = activityFor(output, ctx.params);
  const plan = useMemo(() => practicePlan(ctx, activity), [ctx, activity]);
  const info = OUTPUT_INFO[outputOfActivity(activity)];
  if (!plan.ok) return <OutputFrame title={info.title} description={info.blurb} problem={plan.problem} />;
  const { pages, children, skipped } = plan;
  const top = `${ctx.state.klass?.name ?? ""} · ${weekOf(ctx.today)}`;
  const nobody = pages.length === 0;
  return (
    <OutputFrame title={info.title} canPrint={!nobody}
      description={nobody ? info.blurb : <>{plan.one ? plan.one.name : plural(children, "pupil")} · {plan.set !== null ? `set ${plan.set}` : "their own words"} · {plural(pages.length, "page")}</>}
      choices={<Choices output={outputOfActivity(activity)} ctx={ctx} onChange={onChange} />}
      note={skipped.length && !nobody ? `Left out, with every list finished and nothing to look at again: ${nameList(skipped)}.` : null}>
      {nobody ? (
        <div className="pr-msg card no-print">
          <h2 className="h">Nothing to practise</h2>
          <p className="muted">{plan.one ? `${plan.one.name} has finished every list and has no word to look at again.` : "Everyone has finished every list."} Choose a set under “Which words” to print it anyway.</p>
        </div>
      ) : pages.map((p) => <PracticePageSheet key={`${p.childId}-${p.part}`} activity={activity} page={p} top={top} />)}
    </OutputFrame>
  );
}

/** One A4 practice page. The booklet builder binds these behind a cover. */
export function PracticePageSheet({ activity, page: p, top }: { activity: Activity; page: PracticePage; top: string }) {
  return (
    <Sheet className={`pr-prac ${activity === "" ? "" : "pr-prac--act"}`} label={`${ACTIVITIES.find((a) => a.id === activity)!.label} for ${p.name}${p.parts > 1 ? `, page ${p.part} of ${p.parts}` : ""}`}>
      <div className="pr-doc-top"><PaperLogo className="pr-logo--lg" /><span className="muted">{top}{p.parts > 1 ? ` · page ${p.part} of ${p.parts}` : ""}</span></div>
      <div className="pr-prac-title">
        <div>
          <h1 className="h">{p.possessive} spellings</h1>
          <p>{activity === "" ? p.subtitle : `${ACTIVITIES.find((a) => a.id === activity)!.label} · ${p.subtitle}`}</p>
        </div>
        {p.pill ? <span className="pr-ppill" data-band={p.band}>{p.pill}</span> : null}
      </div>
      {activity === "" ? (
        <>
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
              <HandLine /><HandLine />
            </div>
          </div>
        </>
      ) : <ActivityBody activity={activity} page={p} />}
      <p className="pr-prac-foot muted">{FOOT[activity]}</p>
    </Sheet>
  );
}

const FOOT: Record<Activity, string> = {
  "": "Grown-ups: say each word, then let your child write it without looking. Thank you!",
  trace: "Grown-ups: ask your child to say each letter sound as they trace it. Thank you!",
  missing: "Grown-ups: say each word aloud if your child gets stuck. Thank you!",
  wordsearch: "Grown-ups: ask your child to say each word, and spell it aloud, as they find it. Thank you!",
  sentences: "Grown-ups: ask your child to say the sentence aloud before writing it. Thank you!",
  bingo: "To play: a grown-up reads the words in any order. Cover each word you hear. A full line wins!",
};

function ActivityBody({ activity, page }: { activity: Exclude<Activity, "">; page: PracticePage }) {
  const words = page.words.map((w) => w.word);
  const seed = `${page.childId}:${words.join(",")}`;
  if (activity === "trace") {
    // Long words get one word to trace and a wider line to write on.
    const long = Math.max(0, ...words.map((w) => w.length)) > 8;
    return (
      <>
        <p className="pr-act-how">Trace over each word{long ? "" : " twice"}. Then write it yourself on the last line.</p>
        <div className="pr-trace" data-long={long || undefined}>
          <div className="pr-trace-head" aria-hidden="true"><span>Trace</span>{long ? null : <span>Trace</span>}<span>Write</span></div>
          {words.map((w) => (
            <div className="pr-trace-row" key={w}><HandLine word={w} trace />{long ? null : <HandLine word={w} trace />}<HandLine /></div>
          ))}
        </div>
      </>
    );
  }
  if (activity === "missing") {
    return (
      <>
        <p className="pr-act-how">Fill in the missing letters. Then write the whole word. The word bank will help you.</p>
        <div className="pr-miss">
          {words.map((w) => (
            <div className="pr-miss-row" key={w}><span className="pr-missing w">{missingLetters(w)}</span><HandLine /></div>
          ))}
        </div>
        <div className="pr-bank">
          <h2 className="h">Word bank</h2>
          <ul>{shuffled(words, seeded(seed)).map((w) => <li className="w" key={w}>{w}</li>)}</ul>
        </div>
      </>
    );
  }
  if (activity === "wordsearch") {
    const ws = wordsearch(words, seed);
    return (
      <>
        <p className="pr-act-how">Find each word. Words go across <span aria-hidden="true">→</span> or down <span aria-hidden="true">↓</span>. Tick each one when you find it.</p>
        <div className="pr-ws" style={{ gridTemplateColumns: `repeat(${ws.size}, 1fr)` }} role="img" aria-label={`Wordsearch, ${ws.size} by ${ws.size} letters`}>
          {ws.cells.map((c, i) => <span className="w" key={i}>{c}</span>)}
        </div>
        <ul className="pr-ws-words">
          {ws.placed.map((w) => <li key={w}><span className="pr-tick pr-tick--sm" role="img" aria-label="tick box" /><span className="w">{w}</span></li>)}
        </ul>
      </>
    );
  }
  if (activity === "sentences") {
    return (
      <>
        <p className="pr-act-how">Write a sentence for each word. Start with a capital letter and end with a full stop.</p>
        <div className="pr-sent">
          {words.map((w) => (
            <div className="pr-sent-item" key={w}><span className="pr-sent-word w">{w}</span><HandLine /><HandLine /></div>
          ))}
        </div>
      </>
    );
  }
  const { cols, boards } = bingoBoards(words, seed);
  return (
    <div className="pr-bingo">
      {boards.map((board, i) => (
        <div className="pr-bingo-board" key={i}>
          <h2 className="h">Board {i + 1}</h2>
          <div className="pr-bingo-grid" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
            {board.map((w) => <span className="w" key={w} data-long={w.length > 9 || undefined}>{w}</span>)}
          </div>
        </div>
      ))}
    </div>
  );
}
