// Plan a test (SPEC §4.1): suggested groups, one Create action. reference/S-Plan-L, S-Plan-P.
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BackIcon, PlusIcon, PrintIcon } from "../../components/Icon";
import { Page } from "../../components/Shell";
import { Button, ButtonLink, Initials, Pill, type PillTone } from "../../components/ui";
import { store, useAppState, useClassProgress } from "../../data/app";
import { suggestTests } from "../../data/planner";
import { setRank } from "../../data/rules";
import { summariseTest, type ChildRow } from "../../data/selectors";
import type { Band, WordsPerTest } from "../../data/types";
import { listOfSet } from "../../data/wordLists";
import { useChildPanel } from "../../lib/childPanel";
import { longDate } from "../../lib/dates";
import { planDateFor } from "./planDate";
import "./plan.css";

const SIZES: WordsPerTest[] = [10, 20, 30, 40];
const BAND_TONE: Record<Band, PillTone> = { sun: "sun", sky: "sky", plum: "plum" };

function plural(n: number, one: string, many: string = one + "s"): string { return `${n} ${n === 1 ? one : many}`; }

export function Plan() {
  const state = useAppState();
  const { rows } = useClassProgress();
  const navigate = useNavigate();
  const panel = useChildPanel();
  const klass = state.klass!;
  const [n, setN] = useState<WordsPerTest>(klass.wordsPerTest);
  const [off, setOff] = useState<Record<string, boolean>>({});
  const [changing, setChanging] = useState(false);

  const date = planDateFor(state);
  const suggestions = useMemo(
    () => suggestTests(rows.map((r) => ({ id: r.child.id, name: r.name, progress: r.progress })), { wordsPerTest: n }),
    [rows, n],
  );
  const chosen = suggestions.filter((s) => !off[s.key]);
  const kids = chosen.reduce((a, s) => a + s.childIds.length, 0);
  const existing = state.tests.find((t) => t.date === date);
  const existingStarted = existing ? summariseTest(state, existing).started : false;
  const tests = plural(chosen.length, "test");
  const summary = `${tests} · ${kids} of ${plural(rows.length, "pupil")} · ${n} words each`;
  const createLabel = existing ? `Replace with ${tests}` : `Create ${tests}`;
  // Tests for this day already exist: show them, and keep re-planning one deliberate step away.
  const planned = !!existing && !changing;
  const firstUnmarked = existing ? summariseTest(state, existing).groups.find((g) => !g.complete) : undefined;
  const toMarkHref = existing && firstUnmarked ? `/mark/${existing.id}/${firstUnmarked.group.id}` : "/";
  const inTests = new Set(existing?.groups.flatMap((g) => g.childIds) ?? []);
  const notIn = existing ? rows.filter((r) => !inTests.has(r.child.id) && r.progress.currentSet !== null).map((r) => r.name) : [];

  function create() {
    if (chosen.length === 0) return;
    store.createTests(date, chosen.map((s) => ({ title: s.title, whole: s.whole, childIds: s.childIds, words: s.words })));
    navigate("/");
  }

  // One column per occupied set, lowest first; children who have finished every list come last.
  const cols = useMemo(() => {
    const by = new Map<number, ChildRow[]>();
    for (const r of rows) { const k = setRank(r.progress.currentSet); by.set(k, [...(by.get(k) ?? []), r]); }
    return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([rank, kidsOn]) => {
      const finished = kidsOn[0].progress.currentSet === null;
      const list = listOfSet(rank);
      return { rank, finished, band: list.band, title: finished ? "Finished" : `Set ${rank}`, sub: finished ? "All lists secure" : list.name.replace(" words", ""), kids: kidsOn };
    });
  }, [rows]);

  return (
    <Page className="pl">
      <div className="pl-head">
        <div className="pl-title">
          <p className="h pl-eyebrow"><Link className="pl-back" to="/" aria-label="Back to Tests"><BackIcon size={24} /></Link><span>{planned ? "Planned test" : existing ? "Change the plan" : "Plan a test"}</span></p>
          <h1 className="h pl-h1" id="pl-h1" tabIndex={-1}>{longDate(date)}</h1>
          <p className="muted pl-day">Tests are on {klass.testDay}s. <Link to="/settings">Change the test day in Settings</Link>.</p>
        </div>
        {suggestions.length && !planned ? (
          <div className="pl-sizes">
            <span className="h pl-sizes-label" id="pl-sizes-label">Words per child</span>
            <div role="group" aria-labelledby="pl-sizes-label" className="pl-sizes-btns">
              {SIZES.map((v) => <button key={v} type="button" className="h pl-size" aria-pressed={n === v} onClick={() => setN(v)}>{v}</button>)}
            </div>
          </div>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <div className="card pl-plain"><h2 className="h pl-h2">No pupils yet</h2><p>Add your pupils first, then Spelljar can suggest the tests. <Link to="/settings">Go to Settings</Link>.</p></div>
      ) : planned && existing ? (
        <section className="card pl-plain pl-planned" aria-labelledby="pl-planned-h">
          <h2 className="h pl-h2" id="pl-planned-h">{existing.groups.length === 1 ? "This test is planned" : `These ${existing.groups.length} tests are planned`}</h2>
          <ul className="pl-planned-list">
            {existing.groups.map((g) => {
              const sizes = g.childIds.map((id) => g.words[id]?.length ?? 0);
              const most = Math.max(0, ...sizes);
              return <li key={g.id}><b>{g.title}</b><span className="muted">{plural(g.childIds.length, "pupil")} · {most} words{sizes.some((n) => n !== most) ? " at most" : " each"}</span></li>;
            })}
          </ul>
          {notIn.length ? <p className="pl-notice" role="status"><b>{notIn.length === 1 ? `${notIn[0]} is` : `${notIn.length} pupils are`} not in {existing.groups.length === 1 ? "this test" : "these tests"}</b> (added after it was planned, or finished every list). “Change the plan…” includes anyone new.</p> : null}
          <p>{existingStarted ? "Marking has started. Carry on from Tests." : existing.printedAt ? `Answer sheets printed. Next: dictate the test on ${klass.testDay}, then mark it.` : "Next: print the answer sheets."}</p>
          <div className="pl-planned-actions">
            {existingStarted ? <ButtonLink to={toMarkHref}>Carry on marking</ButtonLink> : existing.printedAt ? <ButtonLink to="/">Back to Tests</ButtonLink> : <ButtonLink to={`/print/answer?test=${existing.id}`}><PrintIcon size={22} strokeWidth={2.4} />Print answer sheets</ButtonLink>}
            {existingStarted ? null : existing.printedAt ? <ButtonLink variant="plain" to={`/print/answer?test=${existing.id}`}>Print answer sheets again</ButtonLink> : <ButtonLink variant="plain" to="/">Back to Tests</ButtonLink>}
            <Button variant="plain" onClick={() => { setChanging(true); requestAnimationFrame(() => document.getElementById("pl-h1")?.focus()); }}>Change the plan…</Button>
          </div>
        </section>
      ) : suggestions.length === 0 ? (
        <div className="card pl-plain"><h2 className="h pl-h2">Nothing left to test</h2><p>Everyone in {klass.name} has finished every word list, so there are no tests to suggest. A 1:1 check will show whether any words have slipped.</p><p><Link to="/?mode=check">Start a 1:1 check</Link></p></div>
      ) : (
        <div className="pl-main">
          <section className="pl-suggest" aria-labelledby="pl-suggest-h">
            <h2 className="h pl-h2" id="pl-suggest-h">Suggested tests</h2>
            <p className="muted pl-lead"><span className="pl-lead-wide">Spelljar groups children by the sets they’re on. Untick a test to leave it out.</span><span className="pl-lead-phone">Suggested from the sets children are on.</span></p>
            {existing ? (
              <p className="pl-notice" role="status">
                <b>Tests are already planned for {longDate(date)}.</b> Creating again replaces them.{existingStarted ? " Children who have already been marked keep their test and their marks." : ""}{" "}
                <button type="button" className="pl-keep" onClick={() => setChanging(false)}>Keep the plan as it is</button>
              </p>
            ) : null}
            {suggestions.map((s) => {
              const on = !off[s.key];
              return (
                <label key={s.key} className="pl-card" data-on={on}>
                  <input type="checkbox" className="pl-tick" checked={on} onChange={() => setOff((o) => ({ ...o, [s.key]: !o[s.key] }))} aria-label={`${s.title}, ${plural(s.childIds.length, "pupil")}, ${s.label}`} />
                  <span className="pl-bar" data-band={s.band} aria-hidden="true" />
                  <span className="pl-card-text">
                    <span className="pl-card-top"><span className="h pl-card-title">{s.title}</span><Pill tone={BAND_TONE[s.band]} className="pl-card-pill">{s.label}</Pill></span>
                    <span className="pl-card-who">{s.names.join(", ")}</span>
                    <span className="muted pl-card-why">{s.why}</span>
                  </span>
                  <span className="h pl-card-count">{plural(s.childIds.length, "pupil")}</span>
                </label>
              );
            })}
            <a className="pl-jump" href="#pl-sets">See who is on which set</a>
          </section>
          <aside className="card pl-ready" aria-labelledby="pl-ready-h">
            <h2 className="h pl-ready-h" id="pl-ready-h">Ready to create</h2>
            <p className="pl-summary" aria-live="polite">{chosen.length ? summary : "Tick at least one test to create."}</p>
            <ul className="pl-hints">
              <li>Words come from each child’s current set, plus any slipped words.</li>
              <li>Answer sheets and the dictation script are made for you.</li>
              {existing ? <li>This replaces the tests already planned for {longDate(date)}.</li> : null}
            </ul>
            <Button className="pl-create" onClick={create} disabled={chosen.length === 0}><PlusIcon size={20} />{createLabel}</Button>
          </aside>
        </div>
      )}

      {rows.length ? (
        <section className="pl-sets" id="pl-sets" aria-labelledby="pl-sets-h">
          <div className="pl-sets-head">
            <h2 className="h pl-h2" id="pl-sets-h">Who is on which set</h2>
            <span className="muted pl-sets-note">One column per set of ten · scroll for more</span>
          </div>
          <div className="pl-scroll" tabIndex={0} role="group" aria-label="Children by set">
            <div className="pl-cols">
              {cols.map((col) => (
                <div className="pl-col" key={col.rank}>
                  <div className="pl-col-head" data-band={col.finished ? "done" : col.band}><span className="h pl-col-set">{col.title}</span><span className="pl-col-band">{col.sub}</span></div>
                  {col.kids.map((k) => (
                    <button type="button" className="pl-kid" key={k.child.id} onClick={() => panel.open(k.child.id)} title={k.name}>
                      <Initials initials={k.initials} band={k.band} size={26} className="pl-kid-ini" /><span className="pl-kid-name">{k.name}</span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </Page>
  );
}
