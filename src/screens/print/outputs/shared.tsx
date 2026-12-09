// Pieces the printed outputs share.
import type { ChangeParams } from "../Choices";
import { HandLine } from "../paper";
import type { PrintCtx } from "../printData";
import "./outputs.css";

export interface OutputProps { ctx: PrintCtx; onChange: ChangeParams; }

/** Look, write, write, write, check: one row of handwriting lines per word (S-PrintPractice). */
export function WordRows({ words }: { words: string[] }) {
  return (
    <>
      <div className="pr-rows-head" aria-hidden="true"><span>Look</span><span>Write</span><span>Write</span><span>Write</span><span>Check</span></div>
      <div className="pr-rows">
        {words.map((word) => (
          <div className="pr-row" key={word}>
            <HandLine word={word} /><HandLine /><HandLine /><HandLine />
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
