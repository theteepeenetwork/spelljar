// Base components on one page, for checking against reference/SJ-System.
import { useState } from "react";
import { Shell, Page } from "../../components/Shell";
import { Button, Initials, LivePill, MarkingTile, Pill, QuietLink, SetStone, SummaryTile, ViewOnlyPill, WordChip, nextTileMark, type TileMark } from "../../components/ui";
import { CloseIcon } from "../../components/Icon";
import type { WordState } from "../../data/types";

const STATES: [WordState, string][] = [["secure", "people"], ["correct", "because"], ["notyet", "through"], ["slipped", "thought"], ["unchecked", "clothes"]];

export function System() {
  const [marks, setMarks] = useState<TileMark[]>(["right", "notyet", "unmarked", "unmarked"]);
  const words = ["because", "thought", "through", "laughed"];
  return (
    <Shell>
      <Page>
        <h1 className="h" style={{ fontSize: "var(--text-display)" }}>Design system</h1>
        <section className="card" style={{ padding: 28, display: "flex", flexDirection: "column", gap: 16 }}>
          <h2 className="h">Buttons</h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
            <Button>Print answer sheets</Button><Button variant="secure">Mark</Button><Button variant="plain">Dictate</Button>
            <Button variant="icon" aria-label="Close"><CloseIcon /></Button><Button disabled>Mark (after Thursday)</Button>
            <QuietLink to="/progress">Open in Progress</QuietLink>
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}><LivePill /><ViewOnlyPill /></div>
        </section>
        <section className="card" style={{ padding: 28, display: "flex", flexDirection: "column", gap: 16 }}>
          <h2 className="h">Word states</h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>{STATES.map(([s, w]) => <WordChip key={s} state={s} word={w} />)}</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>{STATES.map(([s, w]) => <WordChip key={s} state={s} word={w} size={16} />)}</div>
        </section>
        <section className="card" style={{ padding: 28, display: "flex", flexDirection: "column", gap: 16 }}>
          <h2 className="h">Marking tiles</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "6px 8px", maxWidth: 358 }}>
            {words.map((w, i) => <MarkingTile key={w} n={i + 1} word={w} mark={marks[i]} onTap={() => setMarks((m) => m.map((x, j) => (j === i ? nextTileMark(x) : x)))} />)}
          </div>
        </section>
        <section className="card" style={{ padding: 28, display: "flex", flexDirection: "column", gap: 16 }}>
          <h2 className="h">Stones, pills, initials, tiles</h2>
          <div style={{ display: "flex", gap: 28, alignItems: "center" }}>
            <SetStone kind="secure" label="Set 1: secure" /><SetStone kind="partial" right={6} label="Set 2: 6 of 10 right" /><SetStone kind="slipped" label="Set 3: a word slipped" /><SetStone kind="empty" label="Set 4: not started" /><SetStone kind="secure" selected onClick={() => {}} label="Maya, set 14: secure" />
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <Pill tone="sun">First 100 · sets 1–10</Pill><Pill tone="sky">Next 200 · sets 11–30</Pill><Pill tone="plum">Year 3/4</Pill><Pill tone="green">Moved up</Pill><Pill tone="berry">Review set 8: a word slipped</Pill><Pill>10 words</Pill>
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}><Initials initials="Ka" band="sun" /><Initials initials="Ma" band="sky" /><Initials initials="Am" band="plum" /><Initials initials="Ma" band="sky" size={52} /></div>
          <div style={{ display: "flex", gap: 12 }}><SummaryTile good n={6} label="moved up a set" names="Maya, Evie, Freya" /><SummaryTile n={3} label="ready to re-check" names="Oliver, Noah, Leo" /></div>
        </section>
      </Page>
    </Shell>
  );
}
