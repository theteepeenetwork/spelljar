// Pieces the printed outputs share.
import type { ChangeParams } from "../Choices";
import { HandLine } from "../paper";
import type { PrintCtx } from "../printData";
import "./outputs.css";

export interface OutputProps { ctx: PrintCtx; onChange: ChangeParams; }

/** Look, write, write, write, check: one row of handwriting lines per word (S-PrintPractice). */
export function WordRows({ words }: { words: string[] }) {
  // The Look column is as wide as the longest word needs; long words get two wider Write columns instead of three.
  const longest = Math.max(4, ...words.map((w) => w.length));
  const writes = longest > 9 ? 2 : 3;
  const cols = { gridTemplateColumns: `calc(${longest} * var(--hw-x) * 1.2 + 4mm) repeat(${writes}, minmax(0, 1fr)) 10.6mm` };
  const lines = Array.from({ length: writes }, (_, i) => i);
  return (
    <>
      <div className="pr-rows-head" style={cols} data-long={writes === 2 || undefined} aria-hidden="true"><span>Look</span>{lines.map((i) => <span key={i}>Write</span>)}<span>Check</span></div>
      <div className="pr-rows">
        {words.map((word) => (
          <div className="pr-row" style={cols} data-long={writes === 2 || undefined} key={word}>
            <HandLine word={word} />{lines.map((i) => <HandLine key={i} />)}
            <span className="pr-tick" role="img" aria-label="tick box" />
          </div>
        ))}
      </div>
    </>
  );
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
