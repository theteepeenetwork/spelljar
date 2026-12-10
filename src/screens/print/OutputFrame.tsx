// The screen around a printed output: a toolbar (hidden in print) above a
// preview of the real A4 pages.
import { printReturn } from "../../lib/printReturn";
import { useEffect, useRef, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAppState } from "../../data/app";
import { BackIcon, PrintIcon } from "../../components/Icon";
import { Button, ButtonLink } from "../../components/ui";
import { useFitZoom } from "./paper";
import { handFor, type Problem } from "./printData";
import "./PrintOutput.css";

/** A plain message with one link, for a missing test or pupil and for "do this first" cases. */
export function PrintMessage({ problem }: { problem: Problem }) {
  return (
    <div className="pr-msg card">
      <h2 className="h">{problem.title}</h2>
      <p className="muted">{problem.body}</p>
      <ButtonLink to={problem.to} variant={problem.to === "/print" ? "plain" : "primary"}>{problem.linkLabel}</ButtonLink>
      {problem.to === "/print" ? null : <Link className="qlink" to="/print">Back to Print</Link>}
    </div>
  );
}

export function OutputFrame({ title, description, choices, note, problem, land = false, canPrint = true, onBeforePrint, children }: {
  title: string;
  /** One short line: what will print and how many pages. */
  description: ReactNode;
  choices?: ReactNode;
  /** A quiet line under the toolbar, for example who was left out and why. */
  note?: ReactNode;
  problem?: Problem | null;
  land?: boolean;
  canPrint?: boolean;
  /** Runs just before the browser's print dialog opens, from the button or from Ctrl/Cmd+P. Never changes a mark. */
  onBeforePrint?: () => void;
  children?: ReactNode;
}) {
  const ref = useFitZoom(land);
  const state = useAppState(); const [params] = useSearchParams();
  const hand = handFor({ state, params });
  // A trial switch, not in the interface: ?pm=10 prints with 10mm page margins instead of none, to compare how
  // Safari's print dialog draws its thumbnails. Remove once the dialog is settled.
  const pmRaw = Number(params.get("pm")); const pm = Number.isFinite(pmRaw) && pmRaw >= 1 && pmRaw <= 25 ? pmRaw : 0;
  const back = printReturn();
  const before = useRef(onBeforePrint);
  before.current = onBeforePrint;
  const ready = canPrint && !problem;
  useEffect(() => {
    if (!ready) return;
    const fn = () => before.current?.();
    window.addEventListener("beforeprint", fn);
    return () => window.removeEventListener("beforeprint", fn);
  }, [ready]);
  useEffect(() => { const was = document.title; document.title = `${title} · Spelljar`; return () => { document.title = was; }; }, [title]);

  return (
    <div className="pr-out" data-hand={hand} data-pm={pm || undefined}>
      {/* The page box for this output. Word of the day also asks for landscape through its named page (paper.css). */}
      <style>{`@page { size: A4 ${land ? "landscape" : "portrait"}; margin: ${pm ? `${pm}mm` : "0"}; }`}</style>
      <header className="pr-bar no-print">
        <div className="pr-bar-in">
          <Link className="pr-back" to={back.to}><BackIcon size={20} /><span>Back<span className="sr-only"> to {back.name}</span></span></Link>
          <div className="pr-bar-title">
            <h1 className="h">{title}</h1>
            <p className="muted">{description}</p>
          </div>
          <Button className="pr-go" disabled={!ready} onClick={() => { before.current?.(); window.print(); }}><PrintIcon size={22} strokeWidth={2.4} />Print</Button>
        </div>
      </header>
      {choices || note ? (
        <div className="pr-opts no-print">
          {choices ? <div className="pr-bar-choices">{choices}</div> : null}
          {note ? <p className="pr-bar-note muted">{note}</p> : null}
        </div>
      ) : null}
      <main className="pr-preview" ref={ref} data-land={land}>
        {problem ? <PrintMessage problem={problem} /> : children}
        {problem ? null : <p className="pr-foot muted no-print">Printing never changes marks.</p>}
      </main>
    </div>
  );
}
