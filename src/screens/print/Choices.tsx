// The choices each output offers (which test, which children, which set). The
// same controls sit in the Print picker's panel and in an output's toolbar:
// both keep the choices as search parameters. Nothing here changes a mark.
import { usualHand } from "../../lib/hand";
import { useId, type ReactNode } from "react";
import type { Test } from "../../data/types";
import { ALL_SETS, listOfSet } from "../../data/wordLists";
import { longDate } from "../../lib/dates";
import { ACTIVITIES, MAX_FLASH_PACK, MIN_FLASH_PACK, bookletActivities, bookletParam, flashPack, isPracticeOutput, plural, testSummaries, type OutputId, type PrintCtx } from "./printData";

export type ChangeParams = (next: URLSearchParams) => void;

function withParam(params: URLSearchParams, key: string, value: string | null, alsoDrop: string[] = []): URLSearchParams {
  const n = new URLSearchParams(params);
  if (value === null || value === "") n.delete(key); else n.set(key, value);
  for (const k of alsoDrop) n.delete(k);
  return n;
}

function Field({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return <div className="pr-field"><label className="pr-field-l h" htmlFor={id}>{label}</label>{children(id)}</div>;
}

const STATUS_WORD = { planned: "planned", dictated: "dictated", marking: "being marked", marked: "marked" } as const;

/** Which test day. Hidden when there is only one to choose from. */
function TestSelect({ ctx, test, onChange }: { ctx: PrintCtx; test: Test; onChange: ChangeParams }) {
  const all = testSummaries(ctx.state).reverse();
  if (all.length < 2) return null;
  return (
    <Field label="Which test day">
      {(id) => (
        <select id={id} className="field" value={test.id} onChange={(e) => onChange(withParam(ctx.params, "test", e.target.value, ["group"]))}>
          {all.map((s) => <option key={s.test.id} value={s.test.id}>{longDate(s.test.date)} · {STATUS_WORD[s.status]}</option>)}
        </select>
      )}
    </Field>
  );
}

/** Which of the day's tests. At least one stays ticked. */
function GroupChecks({ ctx, test, unit, onChange }: { ctx: PrintCtx; test: Test; unit: string; onChange: ChangeParams }) {
  if (test.groups.length < 2) return null;
  const raw = ctx.params.get("group");
  const on = new Set(raw ? raw.split(",") : test.groups.map((g) => g.id));
  const toggle = (id: string, checked: boolean) => {
    const next = test.groups.filter((g) => (g.id === id ? checked : on.has(g.id))).map((g) => g.id);
    // Keep the chosen test in the link, so the choice does not move to another day.
    onChange(withParam(withParam(ctx.params, "test", test.id), "group", next.length === test.groups.length ? null : next.join(",")));
  };
  return (
    <fieldset className="pr-fieldset">
      <legend className="pr-field-l h">Which tests</legend>
      {test.groups.map((g) => {
        const checked = on.has(g.id);
        return (
          <label key={g.id} className="pr-check">
            <input type="checkbox" checked={checked} disabled={checked && on.size === 1} onChange={(e) => toggle(g.id, e.target.checked)} />
            <span>{g.title} · {plural(g.childIds.length, unit)}</span>
          </label>
        );
      })}
    </fieldset>
  );
}

function PupilSelect({ ctx, allLabel, extra, value, onChange }: { ctx: PrintCtx; allLabel: string; extra?: { value: string; label: string }[]; value: string; onChange: (value: string) => void }) {
  return (
    <Field label="Who for">
      {(id) => (
        <select id={id} className="field" value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">{allLabel}</option>
          {extra?.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
          {ctx.progress.rows.map((r) => <option key={r.child.id} value={r.child.id}>{r.name}</option>)}
        </select>
      )}
    </Field>
  );
}

function SetSelect({ value, ownLabel, onChange }: { value: string; ownLabel: string | null; onChange: (value: string) => void }) {
  return (
    <Field label="Which words">
      {(id) => (
        <select id={id} className="field" value={value} onChange={(e) => onChange(e.target.value)}>
          {ownLabel ? <option value="">{ownLabel}</option> : null}
          {ALL_SETS.map((s) => <option key={s.set} value={String(s.set)}>Set {s.set} · {listOfSet(s.set).name.replace(" words", "")}</option>)}
        </select>
      )}
    </Field>
  );
}

const PLAIN = "__plain";

/** The controls for one output. `test` is the test the plan settled on, when the output has one. */
export function Choices({ output, ctx, test, onChange }: { output: OutputId; ctx: PrintCtx; test?: Test; onChange: ChangeParams }) {
  const p = ctx.params;
  const pupil = p.get("pupil") ?? ""; const set = p.get("set") ?? "";
  // The class's usual letters come from Settings; this tick box prints this one in the other style.
  const usualJoined = usualHand(ctx.state.klass) === "joined";
  const hand = (
    <label className="pr-check pr-check--hand">
      <input type="checkbox" checked={p.get("hand") === "swap"} onChange={(e) => onChange(withParam(p, "hand", e.target.checked ? "swap" : null))} />
      <span>{usualJoined ? "Print letters" : "Joined handwriting"}</span>
    </label>
  );
  switch (output) {
    case "answer":
      return test ? (
        <>
          <TestSelect ctx={ctx} test={test} onChange={onChange} />
          <GroupChecks ctx={ctx} test={test} unit="sheet" onChange={onChange} />
          <label className="pr-check pr-check--split">
            <span>Two sheets per A4 page</span>
            <input type="checkbox" checked={p.get("per") !== "1"} onChange={(e) => onChange(withParam(p, "per", e.target.checked ? null : "1"))} />
          </label>
        </>
      ) : null;
    case "script":
      return test ? (
        <>
          <TestSelect ctx={ctx} test={test} onChange={onChange} />
          <GroupChecks ctx={ctx} test={test} unit="pupil" onChange={(n) => onChange(n)} />
        </>
      ) : null;
    case "practice": case "trace": case "missing": case "wordsearch": case "sentences": case "bingo":
      return (
        <>
          <PupilSelect ctx={ctx} allLabel={`Everyone · ${plural(ctx.progress.rows.length, "pupil")}`} value={pupil} onChange={(v) => onChange(withParam(p, "pupil", v))} />
          <SetSelect value={set} ownLabel={pupil ? "Their own words" : "Each child’s own words"} onChange={(v) => onChange(withParam(p, "set", v))} />
          {hand}
        </>
      );
    case "booklet": {
      const acts = bookletActivities(p);
      return (
        <>
          <fieldset className="pr-field pr-acts">
            <legend className="pr-field-l h">Activities inside</legend>
            {ACTIVITIES.map((a) => (
              <label className="pr-check" key={a.id}>
                <input type="checkbox" checked={acts.includes(a.id)} onChange={(e) => onChange(withParam(p, "acts", bookletParam(e.target.checked ? [...acts, a.id] : acts.filter((x) => x !== a.id)) || "none"))} />
                <span>{a.label}</span>
              </label>
            ))}
          </fieldset>
          <PupilSelect ctx={ctx} allLabel={`Everyone · ${plural(ctx.progress.rows.length, "pupil")}`} value={pupil} onChange={(v) => onChange(withParam(p, "pupil", v))} />
          <SetSelect value={set} ownLabel={pupil ? "Their own words" : "Each child’s own words"} onChange={(v) => onChange(withParam(p, "set", v))} />
          {hand}
        </>
      );
    }
    case "cards": {
      const plain = !pupil && !!set;
      return (
        <>
          <PupilSelect ctx={ctx} allLabel={`Everyone · ${plural(ctx.progress.rows.length, "pupil")}`} extra={[{ value: PLAIN, label: "No names: one plain set" }]}
            value={plain ? PLAIN : pupil}
            onChange={(v) => {
              if (v === PLAIN) onChange(withParam(withParam(p, "pupil", null), "set", set || String(ALL_SETS[0].set)));
              else if (v === "") onChange(withParam(withParam(p, "pupil", null), "set", null));
              else onChange(withParam(p, "pupil", v));
            }} />
          {!plain && !pupil && ctx.progress.rows.length > 1 ? (
            <Field label="Layout">
              {(id) => (
                <select id={id} className="field" value={p.get("layout") === "pages" ? "pages" : ""} onChange={(e) => onChange(withParam(p, "layout", e.target.value))}>
                  <option value="">Stack and cut: a name card on top of each pile</option>
                  <option value="pages">A page per child</option>
                </select>
              )}
            </Field>
          ) : null}
          {plain || pupil ? <SetSelect value={set} ownLabel={plain ? null : "Their current set"} onChange={(v) => onChange(withParam(p, "set", v))} /> : null}
          <Field label="Cards in a pack">
            {(id) => (
              <select id={id} className="field" value={String(flashPack(p))} onChange={(e) => onChange(withParam(p, "pack", e.target.value === String(MAX_FLASH_PACK) ? null : e.target.value))}>
                {Array.from({ length: MAX_FLASH_PACK - MIN_FLASH_PACK + 1 }, (_, i) => MIN_FLASH_PACK + i).map((n) => <option key={n} value={String(n)}>{n === MAX_FLASH_PACK ? `${n} · the whole set` : plain ? `${n} · first words of the set` : `${n} · most needed words`}</option>)}
              </select>
            )}
          </Field>
          {hand}
        </>
      );
    }
    case "wotd":
      return hand;
    default:
      return null;
  }
}

/** True when the output shows any control at all (so an empty row is not drawn). */
export function hasChoices(output: OutputId, ctx: PrintCtx, test?: Test): boolean {
  if (isPracticeOutput(output) || output === "cards" || output === "booklet" || output === "wotd") return true;
  if (output === "answer") return !!test;
  if (output === "script") return !!test && (test.groups.length > 1 || ctx.state.tests.length > 1);
  return false;
}
