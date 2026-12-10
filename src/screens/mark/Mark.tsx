// Mark a test (SPEC §4.2): one child at a time, big tiles, instant taps.
// Phone and tablet portrait: S-Mark-P. Tablet landscape: S-Mark-T. Laptop: S-Mark-L.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowRightIcon, BackIcon, CrossIcon, TickIcon } from "../../components/Icon";
import { Button, Initials, LivePill, MarkingTile, QuietLink, nextTileMark, type TileMark } from "../../components/ui";
import { store, useAppState } from "../../data/app";
import { byName, childMarking, classProgress, shortName, summariseGroup, summariseTest, type ChildMarking } from "../../data/selectors";
import { sheetKey } from "../../data/store";
import type { Band, Result, Test, TestGroup } from "../../data/types";
import { setRangeLabel } from "../../data/wordLists";
import { dayName, shortDayDate } from "../../lib/dates";
import "./mark.css";

const SAID: Record<TileMark, string> = { unmarked: "not marked", right: "right", notyet: "not yet" };
const TO_RESULT: Record<TileMark, Result | null> = { unmarked: null, right: "right", notyet: "wrong" };

interface Kid { id: string; name: string; initials: string; band: Band; status: ChildMarking; }

/** `--dur-celebrate`, which is 0 under reduced motion (device or in-app setting). */
function celebrateMs(): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue("--dur-celebrate").trim();
  const n = parseFloat(raw);
  if (!isFinite(n)) return 0;
  return raw.endsWith("ms") ? n : n * 1000;
}

export function Mark() {
  const { testId, groupId } = useParams();
  const state = useAppState();
  const test = state.tests.find((t) => t.id === testId);
  const group = test?.groups.find((g) => g.id === groupId);
  const known = group ? group.childIds.some((id) => state.children.some((c) => c.id === id)) : false;
  if (!test || !group || !known) {
    return (
      <main className="mk-missing">
        <h1 className="h">This test isn’t here any more</h1>
        <p className="muted">It may have been deleted or planned again. No marks have been lost.</p>
        <QuietLink to="/">Back to your tests</QuietLink>
      </main>
    );
  }
  return <MarkGroup key={`${test.id}/${group.id}`} test={test} group={group} />;
}

function MarkGroup({ test, group }: { test: Test; group: TestGroup }) {
  const state = useAppState();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const byId = classProgress(state).byId;

  const kids: Kid[] = group.childIds
    .map((id) => { const row = byId.get(id); return row ? { id, name: row.name, initials: row.initials, band: row.band, status: childMarking(state, test, group, id) } : null; })
    .filter((k): k is Kid => k !== null)
    .sort(byName);

  // Start on ?at=, or on the first child still to mark. Pinned, so marking a child never moves you on by itself.
  const [startId] = useState(() => (kids.find((k) => k.status === "none" || k.status === "partial") ?? kids[0]).id);
  const at = params.get("at");
  const idx = Math.max(0, kids.findIndex((k) => k.id === (at && kids.some((k2) => k2.id === at) ? at : startId)));
  const cur = kids[idx];
  const prev = idx > 0 ? kids[idx - 1] : null;
  const pending = kids.filter((k) => k.id !== cur.id && (k.status === "none" || k.status === "partial"));
  // After the last child, go back for anyone still unmarked before finishing.
  const next = idx < kids.length - 1 ? kids[idx + 1] : pending[0] ?? null;

  const words = group.words[cur.id] ?? [];
  const sheet = state.sheets.get(sheetKey(test.id, cur.id));
  const markOf = (w: string): TileMark => { const r = sheet?.words[w]; return r === "right" ? "right" : r === "wrong" ? "notyet" : "unmarked"; };
  const absent = cur.status === "absent";
  const nRight = words.filter((w) => markOf(w) === "right").length;
  const nNot = words.filter((w) => markOf(w) === "notyet").length;
  const nBlank = words.length - nRight - nNot;

  const summary = summariseGroup(state, test, group);
  const done = summary.marked + summary.absent;
  const pct = kids.length ? Math.round((done / kids.length) * 100) : 0;
  const sets = summary.ownSets
    ? (summary.setFrom === summary.setTo ? `set ${summary.setFrom}` : `own sets ${summary.setFrom}–${summary.setTo}`)
    : setRangeLabel(summary.setFrom, summary.setTo);
  const savedLocally = state.sync.status !== "synced";

  const [said, setSaid] = useState("");
  const [finished, setFinished] = useState<string | null>(null);
  const nameRef = useRef<HTMLHeadingElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const moved = useRef(false);

  const goTo = (id: string) => {
    moved.current = true;
    setSaid("");
    setParams((p) => { const n = new URLSearchParams(p); n.set("at", id); return n; }, { replace: true });
  };

  // On a new child: back to the top, name focused (so it is read out and Tab starts at word 1).
  useEffect(() => {
    if (!moved.current) return;
    scrollRef.current?.scrollTo({ top: 0 });
    nameRef.current?.focus({ preventScroll: true });
    listRef.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" });
  }, [cur.id]);

  const tap = (word: string) => {
    const to = nextTileMark(markOf(word));
    store.setMark(test.id, cur.id, word, TO_RESULT[to], test.date);
    setSaid(`${word}, ${SAID[to]}`);
  };
  const restRight = () => {
    if (absent || nBlank === 0) return;
    store.markRestRight(test.id, cur.id, words, test.date);
    setSaid(`Rest all right: ${nBlank} ${nBlank === 1 ? "word" : "words"} marked right`);
  };
  const setAbsent = (on: boolean) => {
    store.setAbsent(test.id, cur.id, on);
    setSaid(on ? `${cur.name} marked absent` : `${cur.name} is no longer absent`);
  };
  // The day's other tests that still have someone to mark.
  const othersLeft = test.groups.filter((g) => g.id !== group.id && !summariseGroup(state, test, g).complete).length;
  const finish = () => {
    if (finished) return;
    const now = store.getState();
    const fresh = now.tests.find((t) => t.id === test.id);
    if (fresh) store.setStatus(test.id, summariseTest(now, fresh).status);
    const g = fresh?.groups.find((x) => x.id === group.id);
    const left = fresh && g ? g.childIds.length - summariseGroup(now, fresh, g).marked - summariseGroup(now, fresh, g).absent : 0;
    const ms = celebrateMs();
    const to = othersLeft > 0 ? "/" : "/progress"; // other tests still to mark today: back to them
    if (ms <= 0) { navigate(to); return; }
    setFinished(left > 0 ? `Saved. ${left} still to mark` : othersLeft > 0 ? `Saved. ${othersLeft} more ${othersLeft === 1 ? "test" : "tests"} to mark` : "All marked");
    window.setTimeout(() => navigate(to), ms);
  };
  const onNext = () => { if (next) goTo(next.id); else finish(); };
  const onPrev = () => { if (prev) goTo(prev.id); };

  // Keyboard: n = next child (Tab moves between tiles; Space/Enter cycle a tile).
  const nextRef = useRef(onNext);
  nextRef.current = onNext;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "n" && e.key !== "N") return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault();
      nextRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const nextLabel = next ? `Next: ${shortName(next.name)}` : othersLeft > 0 ? "Finish this test" : "Finish and see progress";
  const backLabel = `Back to ${dayName(test.date)}’s tests`;
  const gridStyle = { "--mk-rows": Math.max(1, Math.ceil(words.length / 2)) } as CSSProperties;

  return (
    <div className="mk">
      <aside className="mk-side">
        <div className="mk-top">
          <Link className="mk-back" to="/" aria-label={backLabel}><BackIcon size={24} /></Link>
          <div className="h mk-title-p">{group.title} · {sets}</div>
          <div className="mk-title-l"><span className="h mk-title-a">{group.title}</span><span className="mk-title-b">{shortDayDate(test.date)} · {sets}</span></div>
          <span className="mk-pill-p"><LivePill>Marking</LivePill></span>
        </div>
        <div className="mk-prog">
          <div className="mk-bar" role="progressbar" aria-label="Children marked" aria-valuemin={0} aria-valuemax={kids.length} aria-valuenow={done} aria-valuetext={`${done} of ${kids.length} marked`}>
            <span style={{ width: `${pct}%` }} />
          </div>
          <span className="mk-prog-text"><span className="mk-prog-p">{done} of {kids.length} marked</span><span className="mk-prog-l">{done} of {kids.length} marked{summary.absent ? ` · ${summary.absent} absent` : ""}</span></span>
        </div>
        <ul className="mk-list" aria-label="Children" ref={listRef}>
          {kids.map((k) => (
            <li key={k.id}>
              <button type="button" className="mk-kid" aria-current={k.id === cur.id ? "true" : undefined} onClick={() => goTo(k.id)}>
                <span className="ini mk-kid-ini" aria-hidden="true">{k.initials}</span>
                <span className="mk-kid-name">{shortName(k.name)}</span>
                {k.status === "marked" ? <span className="mk-kid-tick"><TickIcon size={18} /><span className="sr-only">marked</span></span>
                  : k.status === "absent" ? <span className="mk-kid-note">absent</span>
                  : k.status === "partial" ? <span className="mk-kid-note">started</span> : null}
              </button>
            </li>
          ))}
        </ul>
        {savedLocally ? <p className="mk-saved mk-saved-side">Saved on this device</p> : null}
      </aside>

      <main className="mk-main">
        <div className="mk-head">
          <Initials initials={cur.initials} band={cur.band} size={52} className="mk-avatar" />
          <h1 className="h mk-name" tabIndex={-1} ref={nameRef}>{cur.name}</h1>
          <div className="mk-counts">
            {absent ? <span className="mk-c-blank">Absent</span> : (
              <>
                <span className="mk-c-right"><TickIcon size={16} />{nRight} right</span>
                <span className="mk-c-not"><CrossIcon size={16} />{nNot} not yet</span>
                <span className="mk-c-blank" data-part={nBlank > 0 && nBlank < words.length}>{nBlank} to mark</span>
              </>
            )}
          </div>
          <div className="mk-head-right">
            {absent ? null : <Button variant="plain" className="mk-absent-btn" onClick={() => setAbsent(true)}>Mark as absent</Button>}
            <LivePill>Marking · saves as you tap</LivePill>
          </div>
        </div>

        <div className="mk-scroll" ref={scrollRef}>
          {absent ? (
            <div className="mk-absent">
              <p className="h mk-absent-h">{cur.name} is marked absent</p>
              <p className="muted">An absent test doesn’t count against them. Any marks already tapped are kept.</p>
              <Button variant="plain" onClick={() => setAbsent(false)}>Undo absent</Button>
            </div>
          ) : (
            <div className="mk-grid" style={gridStyle}>
              {words.map((w, i) => <MarkingTile key={`${i}-${w}`} n={i + 1} word={w} mark={markOf(w)} onTap={() => tap(w)} style={{ "--mk-len": w.length } as CSSProperties} />)}
            </div>
          )}
        </div>

        <div className="mk-foot">
          <div className="mk-foot-row">
            {prev ? <button type="button" className="mk-quiet" onClick={onPrev}><BackIcon size={16} />Back: {shortName(prev.name)}</button> : <span />}
            {savedLocally ? <span className="mk-saved">Saved on this device</span> : null}
            {absent ? <span /> : <button type="button" className="mk-quiet" onClick={() => setAbsent(true)}>Mark as absent</button>}
          </div>
          <span className="mk-hint">Tap once for right, again for not yet, again to clear.</span>
          <Button variant="plain" className="mk-prev-l" aria-label="Previous child" disabled={!prev} onClick={onPrev}><BackIcon size={24} /></Button>
          <Button variant="plain" className="mk-rest" disabled={absent} onClick={restRight}>Rest all right</Button>
          <Button className="mk-next" onClick={onNext} title="Shortcut: N" aria-keyshortcuts="n"><span>{nextLabel}</span><ArrowRightIcon size={24} /></Button>
        </div>
      </main>

      <div className="sr-only" aria-live="polite">{said}</div>
      {finished ? (
        <div className="mk-done" role="status">
          <div className="mk-done-card"><span className="mk-done-tick"><TickIcon size={36} /></span><span className="h mk-done-text">{finished}</span></div>
        </div>
      ) : null}
    </div>
  );
}
