// Paper: the pieces every printed page shares. Pages are always white with dark
// ink, whatever the app's theme, and are sized in millimetres and points.
import { useEffect, useRef, type ReactNode } from "react";
import "./paper.css";

/** One A4 page. On screen it is scaled to fit; in print it is exactly one page. */
export function Sheet({ land = false, className = "", label, children }: { land?: boolean; className?: string; label?: string; children: ReactNode }) {
  // .pr-leaf is the box that breaks to a printed page; on screen it has no box of its own (paper.css).
  return <div className="pr-leaf" data-land={land}><section className={`pr-sheet pr-paper ${className}`} data-land={land} aria-label={label}>{children}</section></div>;
}

/**
 * Spelljar's jar for paper. The app's `Logo` is a link at one fixed size; print
 * needs a still picture that scales with the text around it.
 */
export function PaperLogo({ className = "" }: { className?: string }) {
  return (
    <span className={`pr-logo ${className}`}>
      <span className="pr-logo-jar" aria-hidden="true"><span className="pr-logo-lid" /><span className="pr-logo-body"><i /><i /><i /></span></span>
      <span className="pr-logo-word h">spelljar</span>
    </span>
  );
}

/**
 * A word with letters left out ("p l _ _ s e" from missingLetters), each gap a short rule to write
 * the letter on. The rule is drawn, not typed: the handwriting font has no underscore, and a typed
 * one would come out in another typeface.
 */
export function GapWord({ text }: { text: string }) {
  return (
    <span className="pr-gapword">
      {text.split(" ").map((c, i) => (c === "_" ? <i className="pr-gap" key={i}><span className="sr-only">blank</span></i> : <span key={i}>{c}</span>))}
    </span>
  );
}

/** Handwriting lines: top line, dashed mid line, base line, tail line. An optional word sits on them as it should be written. */
export function HandLine({ word, trace = false, gaps = false, className = "" }: { word?: string; /** Pale, to write over. */ trace?: boolean; /** `word` is from missingLetters: draw its gaps. */ gaps?: boolean; className?: string }) {
  return (
    <div className={`pr-hw ${className}`}>
      <i className="pr-hw-top" /><i className="pr-hw-mid" /><i className="pr-hw-base" /><i className="pr-hw-tail" />
      {word ? <span className={`pr-hw-word w ${trace ? "pr-hw-word--trace" : ""}`}>{gaps ? <GapWord text={word} /> : word}</span> : null}
    </div>
  );
}

/** A sentence with the spelling word set in Andika wherever it appears. */
export function SentenceWithWord({ sentence, word }: { sentence: string; word: string }) {
  if (!word.trim()) return <>{sentence}</>;
  // Straight and curly apostrophes are the same word: "it's" matches "It’s".
  const escaped = word.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/['‘’]/g, "['‘’]");
  const parts = sentence.split(new RegExp(`(?<![\\p{L}'’])(${escaped})(?![\\p{L}])`, "iu"));
  return <>{parts.map((part, i) => (i % 2 === 1 ? <span key={i} className="w">{part}</span> : part))}</>;
}

const MM = 96 / 25.4;

/**
 * Scales the sheets inside the returned element to its width, so a phone shows
 * a whole A4 page with no sideways scroll. Print ignores the scale.
 */
export function useFitZoom(land: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const fit = () => {
      const cs = getComputedStyle(el);
      const room = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const zoom = Math.min(1, room / ((land ? 297 : 210) * MM));
      el.style.setProperty("--pr-zoom", String(Math.max(0.1, Math.floor(zoom * 1000) / 1000)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [land]);
  return ref;
}
