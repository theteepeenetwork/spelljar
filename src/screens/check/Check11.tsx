// 1:1 check (SPEC §4.3): one child, one whole list, grouped by set. Taps set TODAY's mark.
// Marks show the way Classroom Hub shows them: the tile itself turns green for right and
// red for not yet as it is tapped, with a star once the word is secure. Each state keeps
// its own icon and fill, so nothing depends on colour alone.
// A child may be sitting beside the teacher, so the words here are the gentler ones.
import { checkReturn } from "../../lib/printReturn";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { BackIcon } from "../../components/Icon";
import { ButtonLink, Initials, LivePill, QuietLink, StateIcon } from "../../components/ui";
import { store, useAppState } from "../../data/app";
import { setRank, snapshotChild } from "../../data/rules";
import { classProgress, rulesOf, sheetsByChild } from "../../data/selectors";
import { checkTestId, sheetKey } from "../../data/store";
import { STATE_LABEL_GENTLE, type ListId, type Result, type WordState } from "../../data/types";
import { LISTS, listOfSet } from "../../data/wordLists";
import { todayISO } from "../../lib/dates";
import "./check11.css";

const LEGEND: WordState[] = ["secure", "correct", "notyet", "slipped", "unchecked"];
const shortList = (name: string) => name.replace(" words", "");

export function Check11() {
  const { childId = "" } = useParams();
  const [params] = useSearchParams();
  const state = useAppState();
  const row = classProgress(state).byId.get(childId);
  const today = todayISO();
  const testId = checkTestId(today);
  const [said, setSaid] = useState("");

  // What the child knew before today's check: today's marks are badges until the check is finished.
  const rules = rulesOf(state);
  const before = useMemo(
    () => (row ? snapshotChild(childId, sheetsByChild(state).get(childId) ?? [], state.tests, rules, { excludeTestId: testId }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [childId, !!row, state.sheets, state.tests, rules.secureAfter, JSON.stringify(rules.moveUp), testId],
  );

  // What the tiles show: the child's words as they stand now, today's taps included.
  const now = useMemo(
    () => (row ? snapshotChild(childId, sheetsByChild(state).get(childId) ?? [], state.tests, rules) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [childId, !!row, state.sheets, state.tests, rules.secureAfter, JSON.stringify(rules.moveUp)],
  );

  // Open at the set the child is working on, not at set 1.
  const listShown = params.get("list") ?? "";
  useEffect(() => {
    document.querySelector('.c11-set[data-current="true"]')?.scrollIntoView({ block: "start" });
  }, [childId, listShown]);

  if (!row || !before || !now) {
    return (
      <main className="c11-missing">
        <h1 className="h">This pupil isn’t in your class</h1>
        <p className="muted">They may have been removed. Choose someone else for a 1:1 check.</p>
        <QuietLink to="/?mode=check">Back to 1:1 checks</QuietLink>
      </main>
    );
  }

  const back = checkReturn();
  const wanted = params.get("list");
  const list = LISTS.find((l) => l.id === (wanted as ListId)) ?? listOfSet(setRank(before.currentSet));
  const todayMarks = state.sheets.get(sheetKey(testId, childId))?.words ?? {};
  const stateOf = (w: string): WordState => now.states.get(w) ?? "unchecked";

  const secure = list.sets.reduce((n, s) => n + s.words.filter((w) => before.states.get(w) === "secure").length, 0);
  const listWords = list.sets.reduce((n, s) => n + s.words.length, 0);
  const lead = `${secure > 0 ? `${secure} of these ${listWords} words secure already. ` : ""}${before.currentSet === null ? "All lists secure." : `Working on set ${before.currentSet}.`}`;
  const todayAll = Object.values(todayMarks);
  const rightToday = todayAll.filter((r) => r === "right").length;
  const notToday = todayAll.length - rightToday;
  const longest = list.sets.reduce((n, s) => Math.max(n, ...s.words.map((w) => w.length)), 0);
  const fit = longest <= 8 ? "short" : longest <= 9 ? "medium" : "long";

  // A whole set at once, for placing a child quickly: marks every word right today; again clears today's marks.
  const setAll = (set: number, words: string[]) => {
    const allRight = words.every((w) => todayMarks[w] === "right");
    for (const w of words) store.setMark(testId, childId, w, allRight ? null : "right", today);
    setSaid(allRight ? `Set ${set}: today’s marks cleared` : `Set ${set}: all ${words.length} marked right today`);
  };
  const tap = (word: string) => {
    const had: Result | undefined = todayMarks[word];
    const to: Result | null = !had ? "right" : had === "right" ? "wrong" : null;
    store.setMark(testId, childId, word, to, today);
    setSaid(`${word}, ${to === "right" ? "right today" : to === "wrong" ? "still learning today" : "today’s mark cleared"}`);
  };

  return (
    <div className="c11" data-band={list.band} data-fit={fit}>
      <header className="c11-head">
        <div className="c11-top">
          <Link className="c11-back" to={back.to} aria-label={`Back to ${back.name}`}><BackIcon size={24} /></Link>
          <Initials initials={row.initials} band={row.band} size={40} className="c11-avatar" />
          <div className="c11-who">
            <h1 className="h c11-name">{row.name}<span className="c11-name-list"> · {shortList(list.name)}</span></h1>
            <span className="c11-sub">{shortList(list.name)} · 1:1 check</span>
            <span className="c11-lead c11-lead-l">{lead}</span>
          </div>
          <div className="c11-right">
            <span className="c11-today">Today: {rightToday} right · {notToday} still learning</span>
            <span className="c11-pill"><LivePill>1:1 check</LivePill></span>
            <ButtonLink className="c11-finish" to={back.to} aria-label={`Finish and go back to ${back.name}`}>Finish</ButtonLink>
          </div>
        </div>
        <p className="c11-lead c11-lead-p">{lead}</p>
        <span className="c11-hint">Tap a word: once for right, twice for still learning, three times to clear. “All right” marks a whole set.</span>
      </header>

      <main className="c11-body">
        <div className="c11-tools">
          <ul className="c11-legend" aria-label="What the colours mean">
            {LEGEND.map((s) => <li key={s}><span className="c11-sw" data-state={s} aria-hidden="true"><StateIcon state={s} size={11} /></span>{STATE_LABEL_GENTLE[s]}</li>)}
            <li><span className="c11-sw" data-state="today" aria-hidden="true" />Marked today</li>
          </ul>
          <nav className="c11-lists" aria-label="Word list">
            {LISTS.map((l) => (
              <Link key={l.id} className="c11-list" to={`?list=${l.id}`} replace aria-current={l.id === list.id ? "page" : undefined}><span>{shortList(l.name)}</span></Link>
            ))}
          </nav>
        </div>

        <div className="c11-sets">
          {list.sets.map((s) => (
            <section className="c11-set" key={s.set} data-current={s.set === before.currentSet ? "true" : undefined} aria-labelledby={`c11-set-${s.set}`}>
              <div className="c11-set-head">
                <h2 className="h c11-set-h" id={`c11-set-${s.set}`}>Set {s.set}</h2>
                <button type="button" className="c11-all" onClick={() => setAll(s.set, s.words)} aria-label={s.words.every((w) => todayMarks[w] === "right") ? `Set ${s.set}: clear today’s marks` : `Set ${s.set}: mark all right`}>
                  {s.words.every((w) => todayMarks[w] === "right") ? "Clear" : "All right"}
                </button>
              </div>
              <div className="c11-grid">
                {s.words.map((w) => {
                  const st = stateOf(w); const t = todayMarks[w];
                  const label = `${w}, ${STATE_LABEL_GENTLE[st].toLowerCase()}${t === "right" ? ", right today" : t === "wrong" ? ", still learning today" : ""}. Tap to mark today.`;
                  return (
                    <button type="button" key={w} className="c11-tile" data-state={st} data-today={t ? "true" : undefined} onClick={() => tap(w)} aria-label={label}>
                      <span className="c11-ico" aria-hidden="true"><StateIcon state={st} size={st === "secure" ? 15 : 13} /></span>
                      <span className="w c11-word" aria-hidden="true">{w}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </main>
      <div className="sr-only" aria-live="polite">{said}</div>
    </div>
  );
}
