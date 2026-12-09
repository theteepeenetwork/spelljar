// First run (SPEC §4.9): "Add your class to begin". reference/S-FirstRun-L, S-FirstRun-P.
// No Shell here: there is nowhere to navigate to until a class exists.
import { SyncPanel } from "../../components/SyncPanel";
import { sync } from "../../data/app";
import { useSyncState } from "../../data/sync";
import { StoryJarImport } from "../../components/StoryJarImport";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Button, Logo } from "../../components/ui";
import { loadSampleClass, store } from "../../data/app";
import { importHubClass, parseHubBackup, type HubClass } from "../../data/hubImport";
import { cleanNames } from "../../data/store";
import "./firstrun.css";

const YEAR_GROUPS = ["Reception", "Year 1", "Year 2", "Year 3", "Year 4", "Year 5", "Year 6", "Mixed years"];
const HEADERS = new Set(["name", "names", "first name", "first names", "firstname", "forename", "pupil", "pupils", "child", "children"]);

/** First column of each row, first word only. Skips a header row. */
export function namesFromSheet(text: string): string[] {
  const out: string[] = [];
  text.replace(/^﻿/, "").split(/\r\n|\r|\n/).forEach((line, i) => {
    const cell = (line.split(/[,;\t]/)[0] ?? "").replace(/^\s*["']|["']\s*$/g, "").trim();
    if (!cell) return;
    if (i === 0 && HEADERS.has(cell.toLowerCase())) return;
    const first = cell.split(/\s+/)[0];
    if (first) out.push(first);
  });
  return out;
}

function guessYear(className: string): string | null {
  const m = /\b(?:year|yr|y)\s*([1-6])\b/i.exec(className);
  if (m) return `Year ${m[1]}`;
  return /\breception\b/i.test(className) ? "Reception" : null;
}

function plural(n: number, one: string, many: string = one + "s"): string { return `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`; }

export function FirstRun() {
  const [name, setName] = useState("");
  const [year, setYear] = useState("");
  const [yearChosen, setYearChosen] = useState(false);
  const [namesText, setNamesText] = useState("");
  const [errors, setErrors] = useState<{ name?: string; names?: string }>({});
  const [sheetNote, setSheetNote] = useState<{ ok: boolean; text: string } | null>(null);
  const sheetInput = useRef<HTMLInputElement>(null);
  const hubInput = useRef<HTMLInputElement>(null);
  const [hub, setHub] = useState<{ file: string; classes: HubClass[]; picked: string } | null>(null);
  const [hubError, setHubError] = useState<string | null>(null);

  const firstNames = cleanNames(namesText.split("\n"));
  const count = firstNames.length;

  function onName(v: string) {
    setName(v);
    if (!yearChosen) setYear(guessYear(v) ?? "");
    if (errors.name) setErrors((e) => ({ ...e, name: undefined }));
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    if (!name.trim()) next.name = "Give your class a name, such as Year 3 Rowan.";
    if (count === 0) next.names = "Add at least one first name, one per line.";
    setErrors(next);
    if (next.name || next.names) {
      document.getElementById(next.name ? "fr-name" : "fr-names")?.focus();
      return;
    }
    store.createClass({ name: name.trim(), yearGroup: year, firstNames });
  }

  async function onSheet(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file) return;
    try {
      const found = namesFromSheet(await file.text());
      if (found.length === 0) { setSheetNote({ ok: false, text: `No names were found in ${file.name}. Save the spreadsheet as a CSV file with the first names in the first column, one per row.` }); return; }
      setNamesText((had) => [...cleanNames(had.split("\n")), ...found].join("\n"));
      setErrors((x) => ({ ...x, names: undefined }));
      setSheetNote({ ok: true, text: `Found ${plural(found.length, "name")} in ${file.name}. First names only were kept. Check the list, then add your class.` });
    } catch {
      setSheetNote({ ok: false, text: `Spelljar could not read ${file.name}. Save the spreadsheet as a CSV file and try again.` });
    }
  }

  async function onHub(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file) return;
    setHub(null); setHubError(null);
    let json: unknown;
    try { json = JSON.parse(await file.text()); }
    catch { setHubError(`Spelljar could not read ${file.name}. Choose a Classroom Hub backup file (it ends in .json).`); return; }
    try {
      const classes = parseHubBackup(json);
      if (classes.length === 0) { setHubError("That backup has no classes with pupils in it."); return; }
      setHub({ file: file.name, classes, picked: classes[0].id });
    } catch (err) {
      setHubError(err instanceof Error ? err.message : "That file is not a Classroom Hub backup.");
    }
  }

  const hubClass = hub?.classes.find((c) => c.id === hub.picked) ?? null;
  const hubResult = hubClass ? importHubClass(hubClass) : null;

  return (
    <main className="fr">
      <div className="fr-intro">
        <Logo />
        <span className="fr-jar" aria-hidden="true"><span className="fr-jar-lid" /><span className="fr-jar-body"><span className="fr-jar-a">a</span><span className="fr-jar-g">g</span></span></span>
        <h1 className="h fr-h1">Add your class to begin</h1>
        <p className="muted fr-lead">Spelljar starts everyone on set 1. A first 1:1 check or test moves each child to the right place.</p>
        <ol className="fr-steps">
          <li><span className="h fr-step-n" data-now="true" aria-hidden="true">1</span><span><b>Add names.</b> First names only, pasted from your register.</span></li>
          <li><span className="h fr-step-n" aria-hidden="true">2</span><span><b>Find each child’s set.</b> A quick 1:1 check, or start everyone on set 1.</span></li>
          <li><span className="h fr-step-n" aria-hidden="true">3</span><span><b>Plan your first test.</b> Spelljar suggests the groups.</span></li>
        </ol>
      </div>

      <div className="fr-side">
        <form className="card fr-card" onSubmit={submit} noValidate>
          <div className="fr-row">
            <label className="fr-field fr-field--name">
              <span className="fr-label">Class name</span>
              <input id="fr-name" className="fr-input" value={name} onChange={(e) => onName(e.target.value)} placeholder="Year 3 Rowan" autoComplete="off" maxLength={40}
                aria-invalid={errors.name ? true : undefined} aria-describedby={errors.name ? "fr-name-err" : undefined} />
            </label>
            <label className="fr-field fr-field--year">
              <span className="fr-label">Year group</span>
              <select className="fr-input" value={year} onChange={(e) => { setYear(e.target.value); setYearChosen(true); }}>
                <option value="">Choose…</option>
                {YEAR_GROUPS.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </label>
          </div>
          {errors.name ? <p className="fr-error" id="fr-name-err" role="alert">{errors.name}</p> : null}
          <label className="fr-field">
            <span className="fr-label">Children’s first names, one per line</span>
            <textarea id="fr-names" className="fr-input fr-names" rows={8} value={namesText} onChange={(e) => { setNamesText(e.target.value); if (errors.names) setErrors((x) => ({ ...x, names: undefined })); }}
              placeholder={"Maya\nOliver\nAmelia\n…"} spellCheck={false} autoCapitalize="words"
              aria-invalid={errors.names ? true : undefined} aria-describedby={`fr-names-hint${errors.names ? " fr-names-err" : ""}`} />
            <span className="muted fr-hint" id="fr-names-hint">First names only. No photos needed.{count ? ` ${plural(count, "name")} so far.` : ""}</span>
          </label>
          {errors.names ? <p className="fr-error" id="fr-names-err" role="alert">{errors.names}</p> : null}
          {sheetNote ? <p className={sheetNote.ok ? "fr-note" : "fr-error"} role="status">{sheetNote.text}</p> : null}
          <Button type="submit" className="fr-submit">{count ? `Add ${plural(count, "child", "children")}` : "Add your class"}</Button>
          <button type="button" className="fr-link" onClick={() => sheetInput.current?.click()}>Import from a spreadsheet instead</button>
          <input ref={sheetInput} type="file" accept=".csv,.txt,text/csv,text/plain" className="sr-only" tabIndex={-1} aria-hidden="true" data-fr-file="sheet" onChange={onSheet} />
        </form>

        <div className="fr-quiet">
          <button type="button" className="fr-link fr-link--quiet" onClick={() => loadSampleClass()}>Try it with a sample class</button>
          <button type="button" className="fr-link fr-link--quiet" onClick={() => hubInput.current?.click()}>Bring a class across from Classroom Hub</button>
          <input ref={hubInput} type="file" accept=".json,application/json" className="sr-only" tabIndex={-1} aria-hidden="true" data-fr-file="hub" onChange={onHub} />
        </div>
        <FirstRunSync />
        <div className="card fr-storyjar"><StoryJarImport mode="create" /></div>
        {hubError ? <p className="fr-error" role="alert">{hubError}</p> : null}
        {hub && hubClass && hubResult ? (
          <section className="card fr-hub" aria-labelledby="fr-hub-h">
            <h2 className="h fr-hub-h" id="fr-hub-h">From Classroom Hub</h2>
            {hub.classes.length > 1 ? (
              <fieldset className="fr-hub-pick">
                <legend className="fr-label">This backup holds {hub.classes.length} classes. Choose one.</legend>
                {hub.classes.map((c) => (
                  <label key={c.id} className="fr-hub-opt">
                    <input type="radio" name="fr-hub-class" checked={hub.picked === c.id} onChange={() => setHub({ ...hub, picked: c.id })} />
                    <span><b>{c.name}</b>{c.year ? ` · ${c.year}` : ""} · {plural(c.pupils.length, "pupil")}</span>
                  </label>
                ))}
              </fieldset>
            ) : null}
            <p className="fr-hub-sum"><b>{hubClass.name}</b>: {plural(hubResult.report.pupils, "pupil")}, {plural(hubResult.report.marks, "mark")} and {plural(hubResult.report.testDays, "test day")} will come across.</p>
            <ul className="fr-hub-notes">{hubResult.report.notes.map((n) => <li key={n}>{n}</li>)}</ul>
            <div className="fr-hub-actions">
              <Button onClick={() => store.restore(hubResult.backup)} disabled={hubResult.report.pupils === 0}>Bring this class across</Button>
              <Button variant="plain" onClick={() => setHub(null)}>Cancel</Button>
            </div>
          </section>
        ) : null}
      </div>
    </main>
  );
}

// Shown only when there is something to offer: a sign-in link, or classes already kept in the account.
function FirstRunSync() {
  const state = useSyncState(sync);
  if (state.kind === "signedOut") return <div className="fr-sync"><SyncPanel context="firstrun" /></div>;
  if (state.kind === "choose" && state.classes.length > 0) return <div className="card fr-storyjar"><SyncPanel context="firstrun" /></div>;
  return null;
}
