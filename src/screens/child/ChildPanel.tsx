// Child panel (SPEC §4.5): view only. Opens from any name as `?child=<id>`.
// A right-hand panel from 768px up, a bottom sheet on a phone. reference/S-Child-L, S-Child-P.
// Nothing here calls a store action: the shortcuts are navigation links.
import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { CloseIcon, PrintIcon } from "../../components/Icon";
import { Button, ButtonLink, Initials, ViewOnlyPill, WordChip } from "../../components/ui";
import { useAppState, useClassProgress } from "../../data/app";
import { NO_GAIN_TESTS } from "../../data/rules";
import type { ChildRow } from "../../data/selectors";
import { FIRST_SET, LAST_SET, LISTS } from "../../data/wordLists";
import { shortDate } from "../../lib/dates";
import { kindOf, stripLabel } from "../progress/sets";
import "./child.css";

const LIST_START = new Set(LISTS.slice(1).map((l) => l.firstSet));
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** "once, please and stopped", each word in Andika. */
function Words({ words }: { words: string[] }) {
  const out: ReactNode[] = [];
  words.forEach((w, i) => {
    if (i > 0) out.push(i === words.length - 1 ? " and " : ", ");
    out.push(<span key={w} className="w">{w}</span>);
  });
  return <>{out}</>;
}
function setList(sets: number[]): string {
  if (sets.length === 1) return `set ${sets[0]} has a slipped word`;
  return `sets ${sets.slice(0, -1).join(", ")} and ${sets[sets.length - 1]} have a slipped word`;
}

export function ChildPanel({ childId, onClose }: { childId: string; onClose: () => void }) {
  const cp = useClassProgress();
  const row = cp.byId.get(childId);
  useEffect(() => { if (!row) onClose(); }, [row, onClose]);
  return row ? <Panel row={row} onClose={onClose} /> : null;
}

function Panel({ row, onClose }: { row: ChildRow; onClose: () => void }) {
  const state = useAppState();
  const titleId = useId();
  const dialog = useRef<HTMLElement>(null);
  const closeBtn = useRef<HTMLSpanElement>(null);

  // A modal dialog: focus moves in and comes back, and the page behind stays still.
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const body = document.body, was = body.style.overflow;
    body.style.overflow = "hidden";
    (closeBtn.current?.querySelector("button") ?? dialog.current)?.focus();
    return () => {
      body.style.overflow = was;
      if (opener && opener.isConnected) opener.focus();
    };
  }, []);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") { e.stopPropagation(); onClose(); return; }
    if (e.key !== "Tab" || !dialog.current) return;
    const items = [...dialog.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
    if (items.length === 0) { e.preventDefault(); return; }
    const first = items[0], last = items[items.length - 1], at = document.activeElement;
    if (e.shiftKey && (at === first || !dialog.current.contains(at))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (at === last || !dialog.current.contains(at))) { e.preventDefault(); first.focus(); }
  };

  const p = row.progress;
  const cur = p.currentSet;
  const curSet = cur === null ? null : p.sets.find((s) => s.set === cur) ?? null;
  const testDay = state.klass?.testDay ?? "Thursday";
  const id = row.child.id;
  const nothingYet = p.counts.secure + p.counts.correct + p.counts.slipped + p.counts.notyet === 0;

  const slipped = p.slippedWords.map((s) => {
    const h = p.history.get(s.word) ?? [];
    let right: string | null = null;
    for (let i = h.length - 2; i >= 0; i--) if (h[i].result === "right") { right = h[i].date; break; }
    return { ...s, right };
  });

  const steps: ReactNode[] = [];
  if (cur === null) steps.push("All lists secure. Keep the words fresh with a 1:1 check now and then.");
  else {
    if (nothingYet) steps.push(`Start with a 1:1 check to see which words ${row.name} already knows.`);
    if (p.focusWords.length) steps.push(<>Practise <Words words={p.focusWords} /> this week.</>);
    if (slipped.length) steps.push(<><Words words={slipped.map((s) => s.word)} /> will be back in {testDay}’s test.</>);
    if (p.flags.noGain) steps.push(`Same set for ${NO_GAIN_TESTS} tests: try a 1:1 check.`);
    if (curSet && !nothingYet) {
      const need = Math.max(1, curSet.words.length - 1);
      steps.push(p.flags.readyToRecheck ? `Re-check set ${cur}: ${curSet.ok} of ${curSet.words.length} right.` : `Re-check set ${cur} once ${need} of ${curSet.words.length} are right.`);
    }
  }

  return (
    <div className="cp-root" onKeyDown={onKeyDown}>
      <div className="cp-scrim" aria-hidden="true" onClick={onClose} />
      <aside ref={dialog} className="cp-panel" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <div className="cp-top">
          <span className="cp-grab" aria-hidden="true" />
          <span ref={closeBtn} className="cp-close"><Button variant="icon" aria-label="Close" onClick={onClose}><CloseIcon size={18} strokeWidth={3.5} /></Button></span>
        </div>

        <div className="cp-head">
          <Initials className="cp-ini" initials={row.initials} band={row.band} size={56} />
          <div className="cp-who">
            <h1 id={titleId} className="h cp-name">{row.name}</h1>
            <span className="muted cp-sub">{cur === null ? "All lists secure" : `Working on set ${cur} · ${row.list.name.replace(" words", "")}`}</span>
          </div>
          <ViewOnlyPill />
        </div>

        <div className="cp-journey">
          <span className="cp-strip" role="img" aria-label={stripLabel(p)}>
            {p.sets.map((s) => <span key={s.set} className={LIST_START.has(s.set) ? "cp-dot cp-list-start" : "cp-dot"} data-kind={kindOf(s, s.set === cur, cur !== null && s.set > cur)} />)}
          </span>
          <span className="muted cp-strip-note">Sets {FIRST_SET}–{LAST_SET}{p.reviewSets.length ? ` · pink ring: ${setList(p.reviewSets)}` : ""}</span>
        </div>

        <div className="cp-counts">
          <div className="cp-count cp-count-good"><span className="h cp-count-n">{p.counts.secure}</span><span className="cp-count-l">{p.counts.secure === 1 ? "word secure" : "words secure"}</span></div>
          <div className="cp-count"><span className="h cp-count-n">{p.counts.correct}</span><span className="cp-count-l">right last time</span></div>
          <div className="cp-count"><span className="h cp-count-n">{p.counts.slipped}</span><span className="cp-count-l">slipped</span></div>
        </div>

        <section className="cp-sec">
          <h2 className="h cp-h2">Focus words</h2>
          {p.focusWords.length
            ? <div className="cp-chips">{p.focusWords.map((w) => <WordChip key={w} word={w} state="notyet" />)}</div>
            : <p className="muted cp-none">{cur === null ? "None." : `None: no word on set ${cur} is marked not yet.`}</p>}
        </section>

        <section className="cp-sec">
          <h2 className="h cp-h2">Slipped words</h2>
          {slipped.length ? (
            <ul className="cp-slips">
              {slipped.map((s) => (
                <li key={s.word}>
                  <WordChip word={s.word} state="slipped" />
                  <span className="muted cp-slip-note">from set {s.set}, {s.right ? `right on ${shortDate(s.right)}, ` : ""}wrong on {shortDate(s.date)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="muted cp-none">None: nothing has slipped.</p>}
        </section>

        {curSet ? (
          <section className="cp-sec cp-now">
            <h2 className="h cp-h2">Set {curSet.set} now</h2>
            <div className="cp-chips cp-chips-tight">{curSet.words.map((w) => <WordChip key={w.word} word={w.word} state={w.state} style={{ fontSize: 18 }} />)}</div>
          </section>
        ) : null}

        <section className="cp-sec cp-sec-steps">
          <h2 className="h cp-h2">Next steps</h2>
          <ol className="cp-steps">{steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
        </section>

        <div className="cp-links">
          <ButtonLink variant="secure" className="cp-check" to={`/check/${id}`}>Start a 1:1 check</ButtonLink>
          <ButtonLink variant="plain" to={`/print/practice?pupil=${encodeURIComponent(id)}`}><PrintIcon size={22} strokeWidth={2.4} />Practice sheet</ButtonLink>
          <ButtonLink variant="plain" to={`/print/cards?pupil=${encodeURIComponent(id)}`}><PrintIcon size={22} strokeWidth={2.4} />Flash cards</ButtonLink>
        </div>
      </aside>
    </div>
  );
}
