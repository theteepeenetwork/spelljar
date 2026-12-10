// Home / Tests (SPEC §4.8): the next test and its week, the two checking modes,
// the day's tests as cards, and earlier tests. reference/S-Home-*, S-Empty-*.
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRightIcon, ChevronRightIcon, JourneyIcon, PlusIcon, PrintIcon, TickIcon } from "../../components/Icon";
import { Page } from "../../components/Shell";
import { ButtonLink, Initials, Logo, Pill, type PillTone } from "../../components/ui";
import { store, useAppState, useClassProgress } from "../../data/app";
import { groupLabel, movedUpIn, summariseTest, type ChildRow, type GroupSummary, type TestSummary } from "../../data/selectors";
import type { AppState } from "../../data/store";
import type { Band } from "../../data/types";
import { listOfSet } from "../../data/wordLists";
import { useChildPanel } from "../../lib/childPanel";
import { daysBetween, dayName, longDate, relativeDay, shortDate, shortDayDate, todayISO } from "../../lib/dates";
import { planDateFor } from "../plan/planDate";
import "./home.css";

const BAND_TONE: Record<Band, PillTone> = { sun: "sun", sky: "sky", plum: "plum" };
/** A test day still to mark stays "next" for this many days after its date. */
const STILL_TO_MARK_DAYS = 14;
/** Groups up to this size list their children by name. */
const NAMED_GROUP_MAX = 8;

type StepKey = "planned" | "print" | "dictate" | "mark" | "progress";
interface Step { key: StepKey; label: string; done: boolean; sub: string; }

function plural(n: number, one: string, many: string = one + "s"): string { return `${n} ${n === 1 ? one : many}`; }
function listName(set: number): string { return listOfSet(set).name.replace(" words", ""); }

/** "Whole class + 2 groups" */
function composition(s: TestSummary): string {
  const whole = s.groups.filter((g) => g.group.whole).length, groups = s.groups.length - whole;
  const parts: string[] = [];
  if (whole) parts.push(whole === 1 ? s.groups.find((g) => g.group.whole)!.group.title : `${whole} main tests`);
  if (groups) parts.push(plural(groups, "group"));
  return parts.join(" + ");
}

function stepsFor(s: TestSummary): Step[] {
  const t = s.test;
  const marked = s.status === "marked";
  const dictated = !!t.dictatedAt || s.started || marked;
  const printed = !!t.printedAt || dictated; // a later step being done means the sheets were in hand
  return [
    { key: "planned", label: "Planned", done: true, sub: shortDayDate(t.createdAt.slice(0, 10)) },
    { key: "print", label: "Print sheets", done: printed, sub: t.printedAt ? shortDayDate(t.printedAt.slice(0, 10)) : printed ? "Done" : "before the test" },
    { key: "dictate", label: "Dictate", done: dictated, sub: shortDayDate(t.date) },
    { key: "mark", label: "Mark", done: marked, sub: `${s.marked} of ${s.of}` },
    { key: "progress", label: "See progress", done: false, sub: "after marking" },
  ];
}

function pickNext(summaries: TestSummary[], today: string): TestSummary | null {
  return summaries.find((s) => s.status !== "marked" && (s.test.date >= today || daysBetween(s.test.date, today) <= STILL_TO_MARK_DAYS)) ?? null;
}

export function Home() {
  const state = useAppState();
  const progress = useClassProgress();
  const [params] = useSearchParams();
  const checkMode = params.get("mode") === "check";
  const today = todayISO();
  const klass = state.klass!;
  const summaries = state.tests.map((t) => summariseTest(state, t));
  const next = pickNext(summaries, today);
  // Just finished marking: keep that test on show for the rest of the week, with "See progress" next.
  const last = [...summaries].reverse().find((s) => s.status === "marked" && daysBetween(s.test.date, today) < 7) ?? null;
  const hero = next ?? last;
  const planDate = planDateFor(state, today);
  const inHero = new Set(hero?.groups.flatMap((g) => g.group.childIds) ?? []);
  const notIn = hero ? progress.rows.filter((r) => !inHero.has(r.child.id) && r.progress.currentSet !== null).map((r) => r.name) : [];

  return (
    <Page className="hm">
      <div className="hm-phonehead">
        <Logo />
        <Link className="hm-classchip" to="/settings">{klass.name}</Link>
      </div>
      {checkMode ? (
        <>
          <ModeSwitch mode="check" />
          <CheckList rows={progress.rows} />
        </>
      ) : state.tests.length === 0 ? (
        <Empty pupils={state.children.length} testDay={klass.testDay} />
      ) : (
        <>
          <section className="hm-top">
            <ModeSwitch mode="tests" />
            {hero ? <Hero s={hero} isNext={hero === next} today={today} planDate={planDate} /> : <NothingPlanned planDate={planDate} />}
          </section>
          {hero && hero === next && notIn.length ? (
            <p className="hm-notin" role="status"><b>{notIn.length === 1 ? `${notIn[0]} is` : `${notIn.length} pupils are`} not in {hero.groups.length === 1 ? "this test" : "these tests"}</b>: added after it was planned. <Link to="/plan">Change the plan</Link> to include them.</p>
          ) : null}
          {hero ? (
            <section className="hm-sec" aria-labelledby="hm-day-h">
              <div className="hm-sec-head">
                <h2 className="h hm-h2" id="hm-day-h">{dayName(hero.test.date)}’s tests</h2>
                {planDate === hero.test.date ? <Link className="h hm-planlink" to="/plan">Change the plan</Link> : null}
              </div>
              {hero.groups.map((g) => <TestCard key={g.group.id} s={hero} g={g} rows={progress.byId} />)}
              {!hero.started ? <DeleteDay testId={hero.test.id} what={`${dayName(hero.test.date)}’s ${hero.groups.length === 1 ? "test" : "tests"}`} /> : null}
            </section>
          ) : null}
          <OtherTests state={state} summaries={summaries.filter((s) => s !== hero)} names={progress.byId} after={hero?.test.date ?? today} testDay={klass.testDay} />
        </>
      )}
    </Page>
  );
}

// ---- Checking mode ----------------------------------------------------------
function ModeSwitch({ mode }: { mode: "tests" | "check" }) {
  return (
    <nav className="hm-modes" aria-label="Class tests or 1:1 checks">
      <p className="h hm-modes-legend" aria-hidden="true">How are you checking?</p>
      <Link className="hm-mode" to="/" aria-current={mode === "tests" ? "true" : undefined}>
        <span className="hm-mode-art hm-mode-art--tests" aria-hidden="true"><i /><i /><i /><i /><i /><i /></span>
        <span className="hm-mode-text"><span className="h hm-mode-title">Class tests</span><span className="hm-mode-desc">Plan, dictate and mark for everyone.</span></span>
        <ModeMark on={mode === "tests"} />
      </Link>
      <Link className="hm-mode" to="/?mode=check" aria-current={mode === "check" ? "true" : undefined}>
        <span className="hm-mode-art hm-mode-art--check" aria-hidden="true"><i /><i /></span>
        <span className="hm-mode-text"><span className="h hm-mode-title">1:1 check</span><span className="hm-mode-desc">Sit with one child and a whole list.</span></span>
        <ModeMark on={mode === "check"} />
      </Link>
    </nav>
  );
}
function ModeMark({ on }: { on: boolean }) {
  return on ? <span className="hm-mode-dot" aria-hidden="true" /> : <span className="hm-mode-go" aria-hidden="true"><ChevronRightIcon size={18} /></span>;
}

// ---- Next test --------------------------------------------------------------
function Hero({ s, isNext, today, planDate }: { s: TestSummary; isNext: boolean; today: string; planDate: string }) {
  const t = s.test;
  const steps = stepsFor(s);
  const current = steps.find((x) => !x.done)!.key;
  const rel = relativeDay(t.date, today);
  const toMark = s.groups.find((g) => !g.complete) ?? s.groups[0];
  if (!toMark) return null;
  return (
    <div className="card hm-hero">
      <div className="hm-hero-head">
        <div className="hm-hero-title">
          <p className="h muted hm-eyebrow">{isNext ? "Next test" : "Last test"}<span className="hm-eyebrow-rel"> · {rel}</span></p>
          <h1 className="h hm-h1">{dayName(t.date)} <span className="hm-h1-date">{shortDate(t.date)}</span></h1>
        </div>
        <p className="muted hm-hero-meta">{plural(s.groups.length, "test")} · {plural(s.of, "pupil")} · {rel}</p>
      </div>
      <ol className="hm-steps" aria-label="Test week">
        {steps.map((step, i) => {
          const now = step.key === current;
          return (
            <li key={step.key} className="hm-step" data-done={step.done} data-now={now} aria-current={now ? "step" : undefined}>
              {i < steps.length - 1 ? <span className="hm-step-line" aria-hidden="true" /> : null}
              <span className="h hm-step-dot">{step.done ? <><TickIcon size={18} /><span className="sr-only">Done: </span></> : i + 1}</span>
              <span className="h hm-step-label">{step.key === "planned" && isNext ? <Link className="hm-step-link" to="/plan">{step.label}<span className="sr-only">: see the plan</span></Link> : step.label}</span>
              <span className="hm-step-sub">{now ? "Do this next" : step.sub}</span>
            </li>
          );
        })}
      </ol>
      <div className="hm-cta">
        {current === "print" ? (
          <><ButtonLink to={`/print/answer?test=${t.id}`}><PrintIcon size={22} strokeWidth={2.4} />Print answer sheets</ButtonLink>
            <ButtonLink variant="plain" to={`/print/script?test=${t.id}`}>Dictation script</ButtonLink>
            <span className="muted hm-cta-note">One sheet per child, with their name and the right number of lines.</span></>
        ) : current === "dictate" ? (
          <><ButtonLink to={`/print/script?test=${t.id}`}>Open the dictation script</ButtonLink>
            <ButtonLink variant="plain" to={`/mark/${t.id}/${toMark.group.id}`}>Start marking</ButtonLink>
            <span className="muted hm-cta-note">Each word with an example sentence, in the order on the answer sheets.</span></>
        ) : current === "mark" ? (
          <><ButtonLink variant="secure" to={`/mark/${t.id}/${toMark.group.id}`}><TickIcon size={20} />{s.started ? "Carry on marking" : "Start marking"}</ButtonLink>
            <span className="muted hm-cta-note">{s.marked} of {plural(s.of, "pupil")} marked{s.absent ? ` · ${s.absent} absent` : ""}.</span></>
        ) : (
          <><ButtonLink to="/progress"><JourneyIcon size={22} />See progress</ButtonLink>
            {planDate !== t.date ? <ButtonLink variant="plain" to="/plan"><PlusIcon size={20} />Plan {shortDayDate(planDate)}</ButtonLink> : null}
            <span className="muted hm-cta-note">Everyone is marked. See who moved up, then plan the next test.</span></>
        )}
      </div>
    </div>
  );
}

function NothingPlanned({ planDate }: { planDate: string }) {
  return (
    <div className="card hm-hero">
      <div className="hm-hero-title">
        <p className="h muted hm-eyebrow">Next test</p>
        <h1 className="h hm-h1 hm-h1--plain">Nothing planned yet</h1>
      </div>
      <p className="hm-none-text">Plan {longDate(planDate)} and Spelljar will group the children by the words they need, then make the answer sheets.</p>
      <div className="hm-cta"><ButtonLink to="/plan"><PlusIcon size={20} />Plan {longDate(planDate)}</ButtonLink></div>
    </div>
  );
}

// ---- Test cards -------------------------------------------------------------
function TestCard({ s, g, rows }: { s: TestSummary; g: GroupSummary; rows: Map<string, ChildRow> }) {
  const panel = useChildPanel();
  const { group } = g;
  const kids = group.childIds.map((id) => rows.get(id)).filter((r): r is ChildRow => !!r);
  const named = !group.whole && kids.length <= NAMED_GROUP_MAX;
  const q = `test=${s.test.id}&group=${group.id}`;
  const words = plural(g.wordCount, "word");
  return (
    <article className="card hm-card">
      <div className="hm-card-main">
        <span className="hm-bar" data-band={g.band} aria-hidden="true" />
        <div className="hm-card-text">
          <h3 className="h hm-card-title">{group.title}</h3>
          <div className="hm-who">
            {named ? <span className="hm-inis">{kids.slice(0, 3).map((k) => <Initials key={k.child.id} initials={k.initials} band={g.band} size={30} />)}</span> : null}
            <span className="muted hm-who-text hm-who-text--wide">
              {named ? kids.map((k, i) => (
                <span key={k.child.id}><button type="button" className="hm-name" onClick={() => panel.open(k.child.id)}>{k.name}</button>{i < kids.length - 1 ? ", " : ""}</span>
              )) : plural(g.of, "pupil")}
              {" · "}{words}
            </span>
            <span className="muted hm-who-text hm-who-text--phone">{g.complete ? "All marked" : g.started ? `${g.marked} of ${g.of} marked` : `${listName(g.setFrom)} · ${words}`}</span>
          </div>
        </div>
      </div>
      <div className="hm-card-pills" data-started={g.started}>
        <Pill tone={BAND_TONE[g.band]} className="hm-setpill">{groupLabel(g)}</Pill>
        {g.complete ? <Pill tone="green"><TickIcon size={14} />All marked</Pill> : g.started ? <Pill tone="quiet">{g.marked} of {g.of} marked</Pill> : null}
      </div>
      <div className="hm-card-actions">
        <ButtonLink variant="plain" className="hm-act-wide" to={`/print/answer?${q}`} aria-label={`Print answer sheets: ${group.title}`}>Print</ButtonLink>
        <ButtonLink variant="plain" className="hm-act-wide" to={`/print/script?${q}`} aria-label={`Dictation script: ${group.title}`}>Dictation script</ButtonLink>
        <ButtonLink variant="secure" className="hm-act-mark" to={`/mark/${s.test.id}/${group.id}`} aria-label={`Mark ${group.title}`}>Mark</ButtonLink>
      </div>
    </article>
  );
}

/** Quietly removes a planned test day that has no marks yet. Asks first. */
function DeleteDay({ testId, what }: { testId: string; what: string }) {
  const [asking, setAskingRaw] = useState(false);
  const back = useRef(false), btn = useRef<HTMLButtonElement>(null);
  const setAsking = (on: boolean) => { back.current = !on; setAskingRaw(on); };
  useEffect(() => { if (!asking && back.current) { back.current = false; btn.current?.focus(); } }, [asking]);
  if (!asking) return <button type="button" className="hm-quiet" ref={btn} onClick={() => setAsking(true)}>Delete {what}</button>;
  return (
    <span className="hm-confirm" role="group" aria-label={`Delete ${what}?`} onKeyDown={(e) => { if (e.key === "Escape") setAsking(false); }}>
      <span>Delete {what}? Nothing has been marked.</span>
      <button type="button" className="hm-quiet hm-quiet--danger" onClick={() => store.deleteTest(testId)}>Yes, delete</button>
      <button type="button" className="hm-quiet" autoFocus onClick={() => setAsking(false)}>Keep {what.endsWith("tests") ? "the tests" : "the test"}</button>
    </span>
  );
}

// ---- Earlier tests ----------------------------------------------------------
function OtherTests({ state, summaries, names, after, testDay }: { state: AppState; summaries: TestSummary[]; names: Map<string, ChildRow>; after: string; testDay: string }) {
  const later = summaries.filter((s) => !s.started && s.test.date > after);
  const earlier = summaries.filter((s) => !later.includes(s)).reverse();
  return (
    <>
      {later.length ? (
        <section className="hm-sec" aria-labelledby="hm-later-h">
          <h2 className="h hm-h2" id="hm-later-h">Planned for later</h2>
          <div className="card hm-list">
            {later.map((s) => (
              <div className="hm-row" key={s.test.id}>
                <b className="hm-row-date">{shortDayDate(s.test.date)}</b>
                <span className="hm-row-what">{composition(s)} · {plural(s.of, "pupil")}</span>
                <DeleteDay testId={s.test.id} what={`the ${shortDate(s.test.date)} ${s.groups.length === 1 ? "test" : "tests"}`} />
              </div>
            ))}
          </div>
        </section>
      ) : null}
      <section className="hm-sec" aria-labelledby="hm-earlier-h">
        <h2 className="h hm-h2" id="hm-earlier-h">Earlier tests</h2>
        {earlier.length === 0 ? (
          <p className="muted hm-none-earlier">Nothing yet. Each {testDay}’s test will be listed here.</p>
        ) : (
          <div className="card hm-list">
            {earlier.map((s) => {
              const absent = s.test.absent.map((id) => names.get(id)?.name).filter(Boolean);
              if (!s.started) {
                return (
                  <div className="hm-row" key={s.test.id}>
                    <b className="hm-row-date">{shortDayDate(s.test.date)}</b>
                    <span className="hm-row-what">{composition(s)} · not marked</span>
                    <DeleteDay testId={s.test.id} what={`the ${shortDate(s.test.date)} ${s.groups.length === 1 ? "test" : "tests"}`} />
                  </div>
                );
              }
              const moved = movedUpIn(state, s.test);
              return (
                <Link className="hm-row hm-row--link" to="/progress" key={s.test.id}>
                  <b className="hm-row-date">{shortDayDate(s.test.date)}</b>
                  <span className="hm-row-what">{composition(s)} · {s.marked} of {s.of} marked{absent.length ? <span className="muted"> ({absent.join(", ")} absent)</span> : null}</span>
                  <Pill tone={moved ? "green" : "quiet"}>{moved} moved up a set</Pill>
                  <ChevronRightIcon size={18} />
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}

// ---- 1:1 check mode ---------------------------------------------------------
function CheckList({ rows }: { rows: ChildRow[] }) {
  return (
    <section className="hm-sec" aria-labelledby="hm-check-h">
      <div className="hm-check-head">
        <h1 className="h hm-check-h1" id="hm-check-h">1:1 check</h1>
        <p className="muted hm-check-lead">Choose a child. You’ll see one whole list, with every word they have already spelt right.</p>
      </div>
      {rows.length === 0 ? (
        <p className="muted">No pupils yet. <Link to="/settings">Add your pupils in Settings</Link>.</p>
      ) : (
        <ul className="hm-kids">
          {rows.map((r) => (
            <li key={r.child.id}>
              <Link className="hm-kid" to={`/check/${r.child.id}`}>
                <Initials initials={r.initials} band={r.band} size={44} />
                <span className="hm-kid-text">
                  <span className="h hm-kid-name">{r.name}</span>
                  <span className="muted hm-kid-set">{r.progress.currentSet === null ? "All lists secure" : `Set ${r.progress.currentSet} · ${r.list.name.replace(" words", "")}`}</span>
                </span>
                <ArrowRightIcon size={18} className="hm-kid-go" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---- Empty state ------------------------------------------------------------
function Empty({ pupils, testDay }: { pupils: number; testDay: string }) {
  return (
    <>
      <div className="card hm-empty">
        <span className="hm-jar" aria-hidden="true"><span className="hm-jar-lid" /><span className="hm-jar-body"><span className="hm-jar-a">a</span><span className="hm-jar-g">g</span></span></span>
        <div className="hm-empty-text">
          <h1 className="h hm-empty-h1">No tests planned yet</h1>
          {pupils > 0 ? (
            <p className="hm-empty-p">Your {plural(pupils, "pupil")} {pupils === 1 ? "is" : "are"} in. Plan a first test and Spelljar will group them by the words they need, then make the answer sheets.</p>
          ) : (
            <p className="hm-empty-p">There are no pupils in this class yet. <Link to="/settings">Add them in Settings</Link>, then plan a first test.</p>
          )}
          <div className="hm-empty-actions">
            <ButtonLink to="/plan"><PlusIcon size={20} />Plan your first test</ButtonLink>
            <ButtonLink variant="plain" to="/?mode=check">Start with 1:1 checks</ButtonLink>
          </div>
        </div>
      </div>
      <div className="hm-soon">
        <div className="hm-soon-box"><h2 className="h hm-soon-h">Progress</h2><p className="muted hm-soon-p">Appears after your first marked test. You’ll see where everyone is and what to do next.</p></div>
        <div className="hm-soon-box"><h2 className="h hm-soon-h">Earlier tests</h2><p className="muted hm-soon-p">Nothing yet. Each {testDay}’s test will be listed here.</p></div>
      </div>
    </>
  );
}
