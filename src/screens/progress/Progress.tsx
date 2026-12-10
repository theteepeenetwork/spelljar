// Progress (SPEC §4.4): view only. Summary, the class journey, most often wrong,
// and every child's sets. reference/S-Progress-L, S-Progress-P, S-Empty-P.
// Nothing on this screen calls a store action: selecting things is view state.
import { planDateFor } from "../plan/planDate";
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { StarIcon } from "../../components/Icon";
import { Page } from "../../components/Shell";
import { ButtonLink, Pill, SetStone, SummaryTile, ViewOnlyPill, WordChip } from "../../components/ui";
import { useAppState, useClassProgress } from "../../data/app";
import { NO_GAIN_TESTS, nextStep } from "../../data/rules";
import { mostMissed, shortName, type ChildRow, type ClassProgress } from "../../data/selectors";
import type { Band } from "../../data/types";
import { ALL_SETS, FIRST_SET, LAST_SET, LISTS, listOfSet } from "../../data/wordLists";
import { useChildPanel } from "../../lib/childPanel";
import { dayName, longDate, shortDayDate } from "../../lib/dates";
import { kindOf, listLabel, setSaid, stripLabel, wordsSlipped } from "./sets";
import "./progress.css";

type FilterId = "all" | "review" | "nogain" | "recheck";

function childCount(n: number): string { return `${n} ${n === 1 ? "pupil" : "pupils"}`; }

// ---- earned motion (SPEC §7) ---------------------------------------------------
const CELEBRATED_KEY = "spelljar/ui/progress-celebrated";
/** How long the star stays after it has popped. */
const STAR_HOLD_MS = 1400;

/**
 * Plays once per marked test in which someone moved up: the summary count runs
 * up and a star pops on the journey. Returns null when nothing is playing.
 * Under reduced motion (--dur-celebrate is 0) it never starts.
 */
function useCelebration(signature: string | null, target: number): { count: number } | null {
  const [count, setCount] = useState<number | null>(null);
  const play = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!signature || target === 0) return;
    if (play.current !== signature) {
      let seen: string | null = null;
      try { seen = localStorage.getItem(CELEBRATED_KEY); localStorage.setItem(CELEBRATED_KEY, signature); } catch { seen = signature; }
      if (seen === signature) return;
      play.current = signature;
    }
    const dur = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--dur-celebrate")) || 0;
    if (dur <= 0 || document.documentElement.dataset.reduceMotion === "true") return;
    let raf = 0, timer = 0, start = 0;
    const tick = (now: number) => {
      if (!start) start = now;
      const t = Math.min(1, (now - start) / dur);
      setCount(Math.round((1 - Math.pow(1 - t, 3)) * target));
      if (t < 1) raf = requestAnimationFrame(tick);
      else timer = window.setTimeout(() => setCount(null), STAR_HOLD_MS);
    };
    setCount(0);
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); clearTimeout(timer); setCount(null); };
  }, [signature, target]);
  return count === null ? null : { count };
}

// ---- names in a summary tile ---------------------------------------------------
const NAMES_SHOWN = 6;

function NameList({ rows, hrefFor }: { rows: ChildRow[]; hrefFor: (id: string) => string }) {
  const [all, setAll] = useState(false);
  if (rows.length === 0) return null;
  const shown = all || rows.length <= NAMES_SHOWN + 1 ? rows : rows.slice(0, NAMES_SHOWN);
  const more = rows.length - shown.length;
  const out: ReactNode[] = [];
  shown.forEach((r, i) => {
    if (i > 0) out.push(i === shown.length - 1 && more === 0 ? " and " : ", ");
    out.push(<Link key={r.child.id} className="pg-name" to={hrefFor(r.child.id)}>{r.name}</Link>);
  });
  return (
    <span className="pg-names">
      {out}
      {more > 0 ? <> and <button type="button" className="pg-more" aria-expanded="false" onClick={() => setAll(true)}>{more} more</button></> : null}
    </span>
  );
}

// ---- the class journey ---------------------------------------------------------
const J_H = 320;                 // artboard height
const MARKER_STEP = 30, MARKER_MIN_STEP = 20, LABEL_ROOM = 40;
const LANE_MARKER = 22, LANE_STEP = 13, LANE_MAX = 8;

interface Geometry { x: (i: number) => number; y: (i: number) => number; bounds: number[]; pathD: string; }

/** The winding path: one stone per set, however many sets the word lists hold. */
function geometry(): Geometry {
  const last = Math.max(1, ALL_SETS.length - 1);
  const x = (i: number) => 3 + (i / last) * 94;
  const y = (i: number) => 230 + 42 * Math.sin((i / last) * Math.PI * 3);
  const pts: string[] = [];
  for (let k = 0; k <= 120; k++) { const i = (k * last) / 120; pts.push(`${(x(i) * 10).toFixed(1)} ${y(i).toFixed(1)}`); }
  // Where one landscape ends and the next begins: half-way between two lists' stones.
  const bounds: number[] = [0]; let n = 0;
  LISTS.forEach((l, k) => { n += l.sets.length; bounds.push(k === LISTS.length - 1 ? 100 : x(n - 0.5)); });
  return { x, y, bounds, pathD: "M" + pts.join(" L") };
}

interface Stack { index: number; set: number; rows: ChildRow[]; movedUp: boolean; }

function stacksOf(rows: ChildRow[]): { stacks: Stack[]; finished: ChildRow[] } {
  const bySet = new Map<number, ChildRow[]>(); const finished: ChildRow[] = [];
  for (const r of rows) {
    const s = r.progress.currentSet;
    if (s === null) { finished.push(r); continue; }
    const l = bySet.get(s); if (l) l.push(r); else bySet.set(s, [r]);
  }
  const stacks: Stack[] = [];
  ALL_SETS.forEach((s, index) => { const l = bySet.get(s.set); if (l) stacks.push({ index, set: s.set, rows: l, movedUp: l.some((r) => r.progress.flags.movedUp) }); });
  return { stacks, finished };
}

function Marker({ row, style, small = false }: { row: ChildRow; style: CSSProperties; small?: boolean }) {
  const set = row.progress.currentSet;
  return <span className={small ? "pg-mk pg-mk-s" : "pg-mk"} data-band={row.band} title={set === null ? `${row.name}, all lists secure` : `${row.name}, set ${set}`} style={style}>{row.initials}</span>;
}
function MoreMarker({ n, band, style, small = false }: { n: number; band: Band; style: CSSProperties; small?: boolean }) {
  return <span className={small ? "pg-mk pg-mk-s pg-mk-more" : "pg-mk pg-mk-more"} data-band={band} title={`${n} more`} style={style}>+{n}</span>;
}

/** Laptop and tablet: the path through three landscapes. */
function JourneyPath({ cp, celebrating }: { cp: ClassProgress; celebrating: boolean }) {
  const geo = useMemo(geometry, []);
  const { stacks, finished } = useMemo(() => stacksOf(cp.rows), [cp.rows]);
  const endIndex = ALL_SETS.length - 1;
  const all: (Stack & { xPct: number; yPx: number; done?: boolean })[] = stacks.map((s) => ({ ...s, xPct: geo.x(s.index), yPx: geo.y(s.index) }));
  // Children who have finished every list stand just past the last stone.
  if (finished.length) all.push({ index: endIndex, set: LAST_SET, rows: finished, movedUp: finished.some((r) => r.progress.flags.movedUp), xPct: 98.6, yPx: geo.y(endIndex) - 34, done: true });
  const movedStones = new Set(stacks.filter((s) => s.movedUp).map((s) => s.index));
  return (
    <div className="pg-journey" aria-hidden="true">
      {LISTS.map((l, k) => <div key={l.id} className="pg-land" data-band={l.band} style={{ left: `${geo.bounds[k]}%`, width: `${geo.bounds[k + 1] - geo.bounds[k]}%` }} />)}
      <svg className="pg-scene" viewBox={`0 0 1000 ${J_H}`} preserveAspectRatio="none">
        {LISTS.map((l, k) => {
          const a = geo.bounds[k] * 10, w = (geo.bounds[k + 1] - geo.bounds[k]) * 10;
          // Rolling hills for the first two lists, mountains for the last (as the artboard draws them).
          if (l.band === "plum") return (
            <g key={l.id}>
              <path className="pg-hill-a" d={`M${a + w * 0.06} 320 L${a + w * 0.41} 230 L${a + w * 0.77} 320 Z`} />
              <path className="pg-hill-b" d={`M${a + w * 0.45} 320 L${a + w * 0.77} 250 L${a + w * 1.08} 320 Z`} />
            </g>
          );
          return (
            <g key={l.id} data-band={l.band}>
              <ellipse className="pg-hill-a" cx={a + w * (l.band === "sun" ? 0.34 : 0.245)} cy={l.band === "sun" ? 330 : 335} rx={w * (l.band === "sun" ? 0.61 : 0.39)} ry={l.band === "sun" ? 60 : 55} />
              <ellipse className="pg-hill-b" cx={a + w * (l.band === "sun" ? 0.88 : 0.74)} cy={l.band === "sun" ? 335 : 340} rx={w * 0.46} ry={l.band === "sun" ? 45 : 60} />
            </g>
          );
        })}
        <path className="pg-path" d={geo.pathD} vectorEffect="non-scaling-stroke" />
      </svg>
      {LISTS.map((l, k) => (
        <span key={l.id} className="pg-land-label h" data-band={l.band} style={{ left: `calc(${geo.bounds[k]}% + 18px)` }}>{l.name} · {childCount(cp.perList[k]?.count ?? 0)}</span>
      ))}
      {ALL_SETS.map((s, i) => <span key={s.set} className="pg-jstone" data-filling={celebrating && movedStones.has(i)} style={{ left: `${geo.x(i)}%`, top: geo.y(i) }} />)}
      {finished.length ? <span className="pg-finish" style={{ left: "98.6%", top: geo.y(endIndex) - 34 }}><StarIcon size={16} /></span> : null}
      {all.map((s) => {
        const base = s.yPx - 44;                               // top of the lowest marker
        const span = Math.max(0, base - LABEL_ROOM);           // room above it
        const n = s.rows.length;
        let step = n > 1 ? Math.min(MARKER_STEP, span / (n - 1)) : MARKER_STEP;
        let shown = s.rows, more = 0;
        if (step < MARKER_MIN_STEP) {
          step = MARKER_MIN_STEP;
          const fit = Math.max(2, Math.floor(span / step) + 1);
          shown = s.rows.slice(0, fit - 1); more = n - shown.length;
        }
        const slots = shown.length + (more ? 1 : 0);
        return (
          <span key={s.done ? "done" : s.set}>
            {shown.map((r, k) => <Marker key={r.child.id} row={r} style={{ left: `${s.xPct}%`, top: base - k * step, zIndex: shown.length + 1 - k }} />)}
            {more ? <MoreMarker n={more} band={s.rows[0].band} style={{ left: `${s.xPct}%`, top: base - shown.length * step }} /> : null}
            {celebrating && s.movedUp ? <span className="pg-star" style={{ left: `${s.xPct}%`, top: base - (slots - 1) * step - 26 }}><StarIcon size={24} /></span> : null}
          </span>
        );
      })}
      <span className="pg-end pg-end-first">Set {FIRST_SET}</span>
      <span className="pg-end pg-end-last">Set {LAST_SET}</span>
    </div>
  );
}

/** Phone: one lane per list, as S-Progress-P draws it. */
function JourneyLanes({ cp }: { cp: ClassProgress }) {
  const { stacks, finished } = useMemo(() => stacksOf(cp.rows), [cp.rows]);
  const lane = (key: string, title: string, count: number, band: Band | "done", cols: { leftPct: number; rows: ChildRow[] }[]) => {
    const tallest = Math.min(LANE_MAX, Math.max(1, ...cols.map((c) => c.rows.length)));
    const height = Math.max(64, 4 + (tallest - 1) * LANE_STEP + LANE_MARKER + 4);
    return (
      <div key={key} className="pg-lane-row">
        <span className="pg-lane-label">{title}<br /><span className="pg-lane-count">{childCount(count)}</span></span>
        <div className="pg-lane" data-band={band} style={{ height }}>
          {cols.map((c) => {
            const over = c.rows.length > LANE_MAX;
            const shown = over ? c.rows.slice(0, LANE_MAX - 1) : c.rows;
            return (
              <span key={c.leftPct}>
                {shown.map((r, k) => <Marker key={r.child.id} small row={r} style={{ left: `${c.leftPct}%`, bottom: 4 + k * LANE_STEP }} />)}
                {over ? <MoreMarker small n={c.rows.length - shown.length} band={c.rows[0].band} style={{ left: `${c.leftPct}%`, bottom: 4 + shown.length * LANE_STEP }} /> : null}
              </span>
            );
          })}
        </div>
      </div>
    );
  };
  return (
    <div className="pg-lanes" aria-hidden="true">
      {LISTS.map((l, k) => lane(l.id, listLabel(l.name), cp.perList[k]?.count ?? 0, l.band,
        stacks.filter((s) => s.set >= l.firstSet && s.set <= l.lastSet).map((s) => ({ leftPct: ((s.set - l.firstSet + 0.5) / l.sets.length) * 100, rows: s.rows }))))}
      {finished.length ? lane("done", "All lists secure", finished.length, "done", [{ leftPct: 50, rows: finished }]) : null}
    </div>
  );
}

/** What the picture shows, in words (SPEC §8). */
function JourneyText({ cp }: { cp: ClassProgress }) {
  return (
    <ul className="sr-only">
      {cp.perList.map(({ list, count }) => {
        const here = cp.rows.filter((r) => r.progress.currentSet !== null && r.list.id === list.id);
        return <li key={list.id}>{list.name}: {childCount(count)}{here.length ? ` (${here.map((r) => `${r.name}, set ${r.progress.currentSet}`).join("; ")})` : ""}.</li>;
      })}
      {cp.finished.length ? <li>All lists secure: {childCount(cp.finished.length)} ({cp.finished.map((r) => r.name).join(", ")}).</li> : null}
    </ul>
  );
}

// ---- every child ---------------------------------------------------------------
interface Sel { childId: string; set: number; }

const STONE = 16, STONE_GAP = 2, LIST_GAP = 10, NAME_W = 140, STEP_W = 226;
const STONES_W = ALL_SETS.length * (STONE + STONE_GAP) - STONE_GAP + (LISTS.length - 1) * LIST_GAP;
const LIST_START = new Set(LISTS.slice(1).map((l) => l.firstSet));

const ChildLine = memo(function ChildLine({ row, selectedSet, onPick, href }: { row: ChildRow; selectedSet: number | null; onPick: (childId: string, set: number) => void; href: string }) {
  const p = row.progress;
  const step = nextStep(p);
  const short = shortName(row.name);
  return (
    <li className="pg-row">
      <Link className="pg-row-name" to={href} aria-label={short === row.name ? undefined : row.name} title={short === row.name ? undefined : row.name}>{short}</Link>
      {/* ≥768: one stone per set, each a button */}
      <span className="pg-stones" onKeyDown={(e) => { // one tab stop per row; arrow keys move along the sets
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
        const el = e.target as HTMLElement, all = el.parentElement!.querySelectorAll<HTMLElement>("button");
        const to = e.key === "Home" ? all[0] : e.key === "End" ? all[all.length - 1] : (e.key === "ArrowLeft" ? el.previousElementSibling : el.nextElementSibling) as HTMLElement | null;
        if (to && to.tagName === "BUTTON") { e.preventDefault(); all.forEach((b) => { b.tabIndex = -1; }); to.tabIndex = 0; to.focus(); }
      }}>
        {p.sets.map((s) => {
          const cur = s.set === p.currentSet;
          return (
            <SetStone key={s.set} size={STONE} kind={kindOf(s, cur, p.currentSet !== null && s.set > p.currentSet)} right={s.ok} of={s.words.length} selected={selectedSet === s.set} tabIndex={cur || (p.currentSet === null && s.set === p.sets[0].set) ? 0 : -1}
              className={LIST_START.has(s.set) ? "pg-list-start" : ""} label={`${row.name}, set ${s.set}: ${setSaid(s, cur, p.currentSet !== null && s.set > p.currentSet)}`} onClick={() => onPick(row.child.id, s.set)} />
          );
        })}
      </span>
      {/* <768: the same sets as a strip of dots (S-Progress-P) */}
      <span className="pg-dots" role="img" aria-label={stripLabel(p)}>
        {p.sets.map((s) => <span key={s.set} className={LIST_START.has(s.set) ? "pg-dot pg-list-start" : "pg-dot"} data-kind={kindOf(s, s.set === p.currentSet, p.currentSet !== null && s.set > p.currentSet)} />)}
      </span>
      <span className="pg-row-step"><Pill tone={step.tone} className="pg-step">{step.text}</Pill></span>
    </li>
  );
});

function Legend() {
  return (
    <div className="pg-legend">
      <span><SetStone kind="secure" size={16} />Secure set</span>
      <span><SetStone kind="partial" right={5} size={16} />Working on (fill = words right)</span>
      <span><SetStone kind="slipped" size={16} />Secure, one word slipped</span>
      <span><SetStone kind="empty" size={16} />Not started</span>
    </div>
  );
}

// ---- the screen ----------------------------------------------------------------
function Jar() {
  return <span className="pg-jar" aria-hidden="true"><span className="pg-jar-lid" /><span className="pg-jar-body"><span className="w pg-jar-a">a</span><span className="w pg-jar-g">g</span></span></span>;
}

function EmptyProgress() {
  const state = useAppState();
  const day = state.tests.length ? dayName(state.tests[state.tests.length - 1].date) : null;
  const checked = state.sheets.size > 0; // marks from 1:1 checks, but no class test marked yet
  return (
    <Page className="pg">
      <div className="pg-head">
        <h1 className="h pg-title">Class progress</h1>
        <ViewOnlyPill />
      </div>
      <div className="card pg-empty">
        <Jar />
        <h2 className="h pg-empty-title">{checked ? "No class test marked yet" : "Nothing to show yet"}</h2>
        <p className="muted pg-empty-text">{checked
          ? "Your 1:1 check marks are saved and show on each child. Mark a class test and this page fills up: who moved up, who needs a review, and the words most children find tricky."
          : "Mark your first test and this fills up: who moved up, who needs a review, and the words most children find tricky."}</p>
        {day
          ? <ButtonLink to="/">Go to {day}’s test</ButtonLink>
          : <ButtonLink to="/plan">Plan your first test</ButtonLink>}
        {day ? null : <Link className="qlink" to="/?mode=check">{checked ? "Carry on with 1:1 checks" : "Start with 1:1 checks"}</Link>}
      </div>
    </Page>
  );
}

export function Progress() {
  const cp = useClassProgress();
  if (!cp.latest) return <EmptyProgress />;
  return <ProgressView cp={cp} />;
}

function ProgressView({ cp }: { cp: ClassProgress }) {
  const state = useAppState();
  const panel = useChildPanel();
  const latest = cp.latest!;
  const toMark = latest.of - latest.marked - latest.absent;
  const planDate = planDateFor(state);
  const nextPlanned = state.tests.some((t) => t.date === planDate);
  const [filter, setFilter] = useState<FilterId>("all");
  const [sel, setSel] = useState<Sel | null>(null);
  const pick = useRef((childId: string, set: number) => setSel({ childId, set })).current;

  const signature = cp.movedUp.length ? `${latest.test.id}:${cp.movedUp.map((r) => r.child.id).join(",")}` : null;
  const celebration = useCelebration(signature, cp.movedUp.length);

  const missed = useMemo(() => mostMissed(state, latest.test), [state, latest.test]);

  const filters: { id: FilterId; label: string; rows: ChildRow[] }[] = [
    { id: "all", label: "Everyone", rows: cp.rows },
    { id: "review", label: "Review due", rows: cp.reviewDue },
    { id: "nogain", label: "No gain", rows: cp.noGain },
    { id: "recheck", label: "Ready to re-check", rows: cp.readyToRecheck },
  ];
  const shown = filters.find((f) => f.id === filter)!.rows;

  // The set on show: the one picked, or the first child's current set to begin with.
  const selRow = (sel && cp.byId.get(sel.childId)) || cp.rows[0];
  const selSetN = sel && cp.byId.has(sel.childId) ? sel.set : (selRow?.progress.currentSet ?? LAST_SET);
  const selSet = selRow?.progress.sets.find((s) => s.set === selSetN) ?? null;
  // Keep the selection ring only where the picked child is on show.
  useEffect(() => { if (sel && !cp.byId.has(sel.childId)) setSel(null); }, [sel, cp.byId]);

  let selSummary = "";
  if (selRow && selSet) {
    const cur = selSet.set === selRow.progress.currentSet;
    selSummary = selSet.passed ? (selSet.slipped > 0 ? `secure set, ${wordsSlipped(selSet.slipped)}` : "secure set")
      : cur ? `working on now · ${selSet.ok} of ${selSet.words.length} right`
      : selSet.ok > 0 ? `${selSet.ok} of ${selSet.words.length} right` : "not started yet";
  }

  const hrefFor = panel.hrefFor;
  const tableWidth = NAME_W + STONES_W + 16 + STEP_W;

  return (
    <Page className="pg">
      <div className="pg-head">
        <h1 className="h pg-title">Class progress</h1>
        <p className="pg-since">Since the test on {longDate(latest.test.date)}</p>
        <ViewOnlyPill />
      </div>
      {toMark > 0 ? (
        <p className="pg-next pg-next--todo" role="status"><b>{toMark} of {latest.of} {latest.of === 1 ? "pupil" : "pupils"} still to mark</b> for {dayName(latest.test.date)}’s {latest.groups.length === 1 ? "test" : "tests"}. <Link className="qlink" to={`/mark/${latest.test.id}/${(latest.groups.find((g) => !g.complete) ?? latest.groups[0]).group.id}`}>Carry on marking</Link></p>
      ) : (
        <nav className="pg-next" aria-label="What next">
          <span className="h pg-next-h">What next</span>
          <Link className="qlink" to="/plan">{nextPlanned ? `See the plan for ${shortDayDate(planDate)}` : `Plan ${shortDayDate(planDate)}`}</Link>
          <Link className="qlink" to={`/print/check?test=${latest.test.id}`}>Print targeted check sheets</Link>
          <Link className="qlink" to="/print/wotd">Print word of the day</Link>
        </nav>
      )}

      <section className="pg-sum" aria-label="Summary">
        <SummaryTile good className="pg-tile pg-tile-up" n={celebration ? celebration.count : cp.movedUp.length} label="moved up a set"
          names={<NameList rows={cp.movedUp} hrefFor={hrefFor} />} />
        <SummaryTile className="pg-tile pg-tile-recheck" n={cp.readyToRecheck.length} label="ready to re-check"
          names={<><span className="pg-tile-what">9 or 10 right on their set</span><NameList rows={cp.readyToRecheck} hrefFor={hrefFor} /></>} />
        <SummaryTile className="pg-tile pg-tile-slip" n={cp.reviewDue.length} label={cp.reviewDue.length === 1 ? "has a slipped word" : "have a slipped word"}
          names={<><span className="pg-tile-what">Right before, wrong since</span><NameList rows={cp.reviewDue} hrefFor={hrefFor} /></>} />
        <SummaryTile className="pg-tile pg-tile-nogain" n={cp.noGain.length} label="no gain"
          names={<><span className="pg-tile-what">Same set for {NO_GAIN_TESTS === 3 ? "three" : NO_GAIN_TESTS} tests</span><NameList rows={cp.noGain} hrefFor={hrefFor} /></>} />
      </section>

      <section className="pg-card pg-journey-card" aria-labelledby="pg-journey-h">
        <div className="pg-card-head">
          <h2 id="pg-journey-h" className="h pg-h2"><span className="pg-wide">The class journey</span><span className="pg-narrow">Where everyone is</span></h2>
          <span className="pg-card-note pg-wide">Each stone is a set of ten words. Each circle is a child.</span>
        </div>
        <div className="pg-journey-scroll"><JourneyPath cp={cp} celebrating={celebration !== null} /></div>
        <JourneyLanes cp={cp} />
        <JourneyText cp={cp} />
      </section>

      <section className="pg-pair">
        <div className="pg-card pg-missed">
          <h2 className="h pg-h3">Most often wrong</h2>
          {missed.length === 0 ? <p className="muted pg-small">No words were wrong in the last test.</p> : null}
          {missed.map((m) => (
            <div key={m.word} className="pg-missed-row">
              <span className="w pg-missed-word">{m.word}</span>
              <span className="pg-bar" aria-hidden="true"><span style={{ width: `${Math.round((m.wrong / Math.max(1, m.of)) * 100)}%` }} /></span>
              <span className="pg-missed-n">{m.wrong} of {m.of}</span>
            </div>
          ))}
        </div>
        {selRow && selSet ? (
          <div className="pg-card pg-set" aria-live="polite">
            <div className="pg-set-head">
              <h2 className="h pg-h3">{selRow.name} · set {selSet.set}</h2>
              <span className="pg-card-note">{listOfSet(selSet.set).name} · {selSummary}</span>
            </div>
            <div className="pg-chips">{selSet.words.map((w) => <WordChip key={w.word} word={w.word} state={w.state} />)}</div>
            <p className="pg-small muted">Select any set below to see its ten words here. Select a name to open that child.</p>
          </div>
        ) : null}
      </section>

      <section className="pg-card pg-every" aria-labelledby="pg-every-h">
        <div className="pg-every-head">
          <h2 id="pg-every-h" className="h pg-h2">Every child</h2>
          <div className="pg-filters" role="group" aria-label="Show">
            {filters.map((f) => (
              <button key={f.id} type="button" className="pg-filter" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label} <span className="pg-filter-n">{f.rows.length}</span></button>
            ))}
          </div>
        </div>
        <Legend />
        <div className="pg-table-scroll">
          <div className="pg-table" style={{ "--pg-table-w": `${tableWidth}px`, "--pg-stones-w": `${STONES_W}px`, "--pg-name-w": `${NAME_W}px` } as CSSProperties}>
            <div className="pg-cols" aria-hidden="true">
              <span className="pg-col-name">Child</span>
              {LISTS.map((l, k) => (
                <span key={l.id} className="pg-col-list" data-band={l.band} style={{ width: l.sets.length * (STONE + STONE_GAP) + (k > 0 ? LIST_GAP : 0), paddingLeft: k > 0 ? LIST_GAP : 0 }}>{listLabel(l.name)}</span>
              ))}
              <span className="pg-col-step">Next step</span>
            </div>
            {shown.length === 0 ? <p className="muted pg-none">No children here right now.</p> : (
              <ul className="pg-rows">
                {shown.map((r) => <ChildLine key={r.child.id} row={r} href={hrefFor(r.child.id)} onPick={pick} selectedSet={sel && sel.childId === r.child.id ? sel.set : (!sel && r === selRow ? selSetN : null)} />)}
              </ul>
            )}
          </div>
        </div>
      </section>
    </Page>
  );
}
