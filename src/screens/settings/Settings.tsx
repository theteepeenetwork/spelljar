// Settings (SPEC §4.9, reference/S-Settings-L). On a phone the sections stack in one column.
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { CrossIcon, PlusIcon } from "../../components/Icon";
import { Page } from "../../components/Shell";
import { Button, Initials, Pill, type PillTone } from "../../components/ui";
import { store, useAppState, useClassProgress } from "../../data/app";
import { SyncPanel, removeClassEverywhere } from "../../components/SyncPanel";
import { StoryJarImport } from "../../components/StoryJarImport";
import { importHubClass, parseHubBackup, type HubClass, type HubImportReport } from "../../data/hubImport";
import { classProgress } from "../../data/selectors";
import { MemoryStore } from "../../data/storage";
import { SpelljarStore, type SpelljarBackup } from "../../data/store";
import type { Band, MoveUpRule, SecureAfter, TestDay, Theme, WordsPerTest, Handwriting } from "../../data/types";
import { LISTS, setRangeLabel } from "../../data/wordLists";
import { DAYS, todayISO } from "../../lib/dates";
import "./settings.css";

const MAX_PUPILS = 40; // SPEC §9: a class of 1–40 children
const FIRST_SHOWN = 10;
const TONE: Record<Band, PillTone> = { sun: "sun", sky: "sky", plum: "plum" };

const SECTIONS = [
  { id: "class", label: "Class and pupils" },
  { id: "tests", label: "Tests and marking" },
  { id: "lists", label: "Word lists" },
  { id: "look", label: "Appearance" },
  { id: "data", label: "Your data" },
];

const pupils = (n: number) => `${n} ${n === 1 ? "pupil" : "pupils"}`;

// ---- first names only -------------------------------------------------------
/** SPEC §9: a first name, or a first name and one initial ("Sam R"). Anything more is left out. */
export function tidyName(raw: string): { name: string; trimmed: boolean } {
  const parts = raw.replace(/[,;]/g, " ").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { name: "", trimmed: false };
  if (parts.length === 1) return { name: parts[0], trimmed: false };
  const initial = parts[parts.length - 1].replace(/[^\p{L}]/gu, "").charAt(0).toUpperCase();
  const name = initial ? `${parts[0]} ${initial}` : parts[0];
  return { name, trimmed: name !== parts.join(" ") };
}
function tidyNames(lines: string[]): { names: string[]; trimmed: number } {
  const all = lines.map(tidyName).filter((n) => n.name);
  return { names: all.map((n) => n.name), trimmed: all.filter((n) => n.trimmed).length };
}
/** A .csv or .txt class list: the first column of each row, first word only. */
export function namesFromFile(text: string): string[] {
  const rows = text.replace(/^﻿/, "").split(/\r?\n/).map((row) => row.split(/[,;\t]/)[0].replace(/["']/g, "").trim().split(/\s+/)[0] ?? "").filter(Boolean);
  if (rows.length > 1 && /^(first|forename|name|pupil|child)/i.test(rows[0])) rows.shift(); // a heading row
  return rows;
}
const TRIM_NOTE = "First names only: surnames were shortened to one initial.";

// ---- small pieces -----------------------------------------------------------
interface Option<T> { value: T; label: string; }

/** A row of choices where one is picked: arrow keys move, like radio buttons. */
function Choice<T>({ label, options, value, onChange }: { label: string; options: Option<T>[]; value: T; onChange: (v: T) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const key = (v: T) => JSON.stringify(v);
  const at = Math.max(0, options.findIndex((o) => key(o.value) === key(value)));
  const onKey = (e: KeyboardEvent, i: number) => {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={label} className="st-choice">
      {options.map((o, i) => (
        <button key={key(o.value)} ref={(el) => { refs.current[i] = el; }} type="button" role="radio" aria-checked={i === at} tabIndex={i === at ? 0 : -1}
          className="st-opt h" onClick={() => onChange(o.value)} onKeyDown={(e) => onKey(e, i)}>{o.label}</button>
      ))}
    </div>
  );
}

/** An inline confirmation: sits in its section, takes focus when it opens, Escape cancels. */
function Confirm({ title, danger = false, onCancel, children }: { title: string; danger?: boolean; onCancel: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <div ref={ref} className="st-confirm" data-danger={danger} role="group" aria-labelledby={id} tabIndex={-1}
      onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onCancel(); } }}>
      <h3 id={id} className="h st-confirm-title">{title}</h3>
      {children}
    </div>
  );
}

function downloadMarks() {
  const backup = store.exportAll();
  const slug = (backup.class?.name ?? "class").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "class";
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url; a.download = `spelljar-${slug}-${todayISO()}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Checks a download on a throwaway store first, so a bad file never touches the class on this device. */
function checkDownload(parsed: unknown): SpelljarBackup {
  if (!parsed || typeof parsed !== "object") throw new Error("That does not look like a Spelljar download.");
  try {
    const trial = new SpelljarStore(new MemoryStore());
    trial.restore(parsed as SpelljarBackup);
    classProgress(trial.getState());
  } catch (e) {
    if (e instanceof Error && !(e instanceof TypeError) && !(e instanceof RangeError)) throw e;
    throw new Error("That file is damaged, so it cannot be restored.");
  }
  return parsed as SpelljarBackup;
}
const messageOf = (e: unknown) => (e instanceof Error && !(e instanceof SyntaxError) ? e.message : "That file could not be read. Choose a .json file.");

// ---- Class and pupils -------------------------------------------------------
function ClassSection() {
  const { klass, children } = useAppState();
  const { rows } = useClassProgress();
  const [name, setName] = useState(klass?.name ?? "");
  const [year, setYear] = useState(klass?.yearGroup ?? "");
  useEffect(() => { setName(klass?.name ?? ""); setYear(klass?.yearGroup ?? ""); }, [klass?.name, klass?.yearGroup]);

  const [panel, setPanel] = useState<"none" | "add" | "import">("none");
  const [one, setOne] = useState("");
  const [many, setMany] = useState("");
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameTo, setRenameTo] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);
  const addRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const room = MAX_PUPILS - children.length;
  const full = room <= 0;
  const shown = showAll || renaming || removing ? rows : rows.slice(0, FIRST_SHOWN);
  const say = (n: string, p = "") => { setNote(n); setProblem(p); };

  const open = (which: "add" | "import") => { setPanel(panel === which ? "none" : which); say(""); };
  const add = (lines: string[]): boolean => {
    const { names, trimmed } = tidyNames(lines);
    if (names.length === 0) { say("", "Type a first name to add."); return false; }
    if (names.length > room) { say("", `A class can have up to ${MAX_PUPILS} pupils. There is room for ${room} more, and this list has ${names.length}.`); return false; }
    store.addChildren(names);
    setShowAll(true);
    say(`Added ${names.length === 1 ? names[0] : pupils(names.length)}.${trimmed ? " " + TRIM_NOTE : ""}`);
    return true;
  };
  const readFile = async (file: File | undefined) => {
    if (!file) return;
    const names = namesFromFile(await file.text());
    if (names.length === 0) { say("", "No names were found in that file. It needs one first name per row, in the first column."); return; }
    setMany(names.join("\n"));
    say(`${pupils(names.length)} found in ${file.name}. Check the names, then add them.`);
  };
  const saveRename = (id: string) => {
    const { name: tidy, trimmed } = tidyName(renameTo);
    if (!tidy) { say("", "A pupil needs a first name."); return; }
    store.renameChild(id, tidy);
    setRenaming(null);
    say(`Saved as ${tidy}.${trimmed ? " " + TRIM_NOTE : ""}`);
    requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>(`[data-rename="${id}"]`)?.focus());
  };
  const manyCount = tidyNames(many.split("\n")).names.length;

  return (
    <section id="class" className="card st-card" aria-labelledby="st-h-class">
      <h2 id="st-h-class" className="h st-h2" tabIndex={-1}>Class and pupils</h2>
      <div className="st-two">
        <label className="st-field"><span className="st-label">Class name</span>
          <input className="st-input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)}
            onBlur={() => { const v = name.trim(); if (!v) setName(klass?.name ?? ""); else if (v !== klass?.name) store.updateClass({ name: v }); }} />
        </label>
        <label className="st-field"><span className="st-label">Year group</span>
          <input className="st-input" value={year} maxLength={30} onChange={(e) => setYear(e.target.value)}
            onBlur={() => { const v = year.trim(); if (v !== klass?.yearGroup) store.updateClass({ yearGroup: v }); }} />
        </label>
      </div>

      <div className="st-between">
        <span className="st-strong">{pupils(children.length)}</span>
        <span className="st-btns">
          <Button variant="plain" disabled={full} aria-expanded={panel === "add"} onClick={() => open("add")}><PlusIcon size={20} />Add pupils</Button>
          <Button variant="plain" disabled={full} aria-expanded={panel === "import"} onClick={() => open("import")}>Import a list</Button>
        </span>
      </div>
      {full ? <p className="st-hint">The class is full: {MAX_PUPILS} pupils is the most a class can have.</p> : null}

      {panel === "add" && !full ? (
        <form className="st-panel" onSubmit={(e) => { e.preventDefault(); if (add([one])) { setOne(""); addRef.current?.focus(); } }}>
          <label className="st-field st-grow"><span className="st-label">First name</span>
            <input ref={addRef} className="st-input" value={one} autoFocus autoComplete="off" maxLength={40} onChange={(e) => setOne(e.target.value)} />
          </label>
          <Button type="submit">Add pupil</Button>
          <Button variant="plain" onClick={() => setPanel("none")}>Done</Button>
        </form>
      ) : null}

      {panel === "import" && !full ? (
        <form className="st-panel st-panel-col" onSubmit={(e) => { e.preventDefault(); if (add(many.split("\n"))) { setMany(""); setPanel("none"); } }}>
          <label className="st-field"><span className="st-label">Paste first names, one per line</span>
            <textarea className="st-input st-area" rows={6} value={many} autoFocus autoComplete="off" spellCheck={false} onChange={(e) => setMany(e.target.value)} />
          </label>
          <span className="st-hint">Or choose a .csv or .txt file. Spelljar reads the first column and keeps the first word of each row.</span>
          <span className="st-btns">
            <input ref={fileRef} type="file" accept=".csv,.txt,text/csv,text/plain" className="sr-only" tabIndex={-1} aria-label="Class list file"
              onChange={(e) => { void readFile(e.target.files?.[0]); e.target.value = ""; }} />
            <Button variant="plain" onClick={() => fileRef.current?.click()}>Choose a file…</Button>
            <Button type="submit" disabled={manyCount === 0}>{manyCount ? `Add ${pupils(manyCount)}` : "Add pupils"}</Button>
            <Button variant="plain" onClick={() => setPanel("none")}>Cancel</Button>
          </span>
        </form>
      ) : null}

      <p className="st-status" role="status">{note}</p>
      {problem ? <p className="st-problem" role="alert">{problem}</p> : null}

      <ul className="st-pupils" ref={listRef}>
        {shown.map((r) => (
          <li key={r.child.id} className="st-pupil" data-open={removing === r.child.id}>
            {renaming === r.child.id ? (
              <form className="st-row" onSubmit={(e) => { e.preventDefault(); saveRename(r.child.id); }}>
                <Initials initials={r.initials} band={r.band} size={28} />
                <input className="st-input st-rename" aria-label={`New name for ${r.name}`} value={renameTo} autoFocus autoComplete="off" maxLength={40}
                  onChange={(e) => setRenameTo(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") setRenaming(null); }} />
                <button type="submit" className="st-link">Save</button>
                <button type="button" className="st-link st-link-quiet" onClick={() => setRenaming(null)}>Cancel</button>
              </form>
            ) : (
              <div className="st-row">
                <Initials initials={r.initials} band={r.band} size={28} />
                <span className="st-name">{r.name}</span>
                <span className="muted st-set">{r.progress.currentSet === null ? "all lists secure" : `set ${r.progress.currentSet}`}</span>
                <button type="button" className="st-link" data-rename={r.child.id} aria-label={`Rename ${r.name}`}
                  onClick={() => { setRenaming(r.child.id); setRenameTo(r.child.firstName); setRemoving(null); say(""); }}>Rename</button>
                <button type="button" className="st-x" aria-label={`Remove ${r.name}`} aria-expanded={removing === r.child.id}
                  onClick={() => { setRemoving(removing === r.child.id ? null : r.child.id); setRenaming(null); say(""); }}><CrossIcon size={16} /></button>
              </div>
            )}
            {removing === r.child.id ? (
              children.length <= 1 ? (
                <Confirm title="A class needs at least one pupil" onCancel={() => setRemoving(null)}>
                  <p className="st-confirm-text">Add another pupil first, or remove the whole class under Your data.</p>
                  <span className="st-btns"><Button variant="plain" onClick={() => setRemoving(null)}>OK</Button></span>
                </Confirm>
              ) : (
                <Confirm title={`Remove ${r.name}?`} danger onCancel={() => setRemoving(null)}>
                  <p className="st-confirm-text">Every mark {r.name} has goes too. This cannot be undone.</p>
                  <span className="st-btns">
                    <Button variant="plain" onClick={() => setRemoving(null)}>Keep {r.name}</Button>
                    <Button variant="plain" className="st-danger" onClick={() => { store.removeChild(r.child.id); setRemoving(null); say(`Removed ${r.name} and their marks.`); }}>Remove {r.name} and their marks</Button>
                  </span>
                </Confirm>
              )
            ) : null}
          </li>
        ))}
      </ul>
      {rows.length > FIRST_SHOWN ? (
        <button type="button" className="st-link st-showall" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>{showAll ? `Show the first ${FIRST_SHOWN}` : `Show all ${rows.length}`}</button>
      ) : null}
      <p className="muted st-small">First names only. Spelljar never asks for photos; children appear as initials.</p>
    </section>
  );
}

// ---- Tests and marking ------------------------------------------------------
const MOVE_UP: Option<MoveUpRule>[] = [
  { value: { kind: "allTen" }, label: "All ten words right" },
  { value: { kind: "nineOfTen" }, label: "9 of 10 right" },
  { value: { kind: "testScore", percent: 90 }, label: "18 of 20 on a test" },
];
const MOVE_UP_HELP: Record<MoveUpRule["kind"], string> = {
  allTen: "A child moves on when every word in their set is right or secure.",
  nineOfTen: "A child moves on when 9 of the ten words in their set are right or secure.",
  testScore: "A child moves on when they get 90% of a test on their set right: 18 of 20, or 9 of 10.",
};

function TestsSection() {
  const { klass } = useAppState();
  if (!klass) return null;
  return (
    <section id="tests" className="card st-card" aria-labelledby="st-h-tests">
      <h2 id="st-h-tests" className="h st-h2" tabIndex={-1}>Tests and marking</h2>
      <div className="st-group"><span className="st-strong">Test day</span>
        <Choice<TestDay> label="Test day" value={klass.testDay} options={DAYS.map((d) => ({ value: d, label: d.slice(0, 3) }))} onChange={(testDay) => store.updateClass({ testDay })} />
      </div>
      <div className="st-group"><span className="st-strong">Words per child</span>
        <Choice<WordsPerTest> label="Words per child" value={klass.wordsPerTest} options={([10, 20, 30, 40] as WordsPerTest[]).map((n) => ({ value: n, label: String(n) }))} onChange={(wordsPerTest) => store.updateClass({ wordsPerTest })} />
      </div>
      <div className="st-group"><span className="st-strong">A word is secure when it’s right</span>
        <Choice<SecureAfter> label="Secure after" value={klass.secureAfter} options={([1, 2, 3, 4] as SecureAfter[]).map((n) => ({ value: n, label: n === 1 ? "Once" : `${n} times` }))} onChange={(secureAfter) => store.updateClass({ secureAfter })} />
        <span className="muted st-small">{klass.secureAfter === 1 ? "As soon as it is right once. Then it counts towards moving up a set." : "In a row, across different tests. Then it counts towards moving up a set."}</span>
      </div>
      <div className="st-group"><span className="st-strong">A child moves up a set with</span>
        <Choice<MoveUpRule> label="Moving up a set" value={klass.moveUp.kind === "testScore" ? { kind: "testScore", percent: 90 } : klass.moveUp} options={MOVE_UP} onChange={(moveUp) => store.updateClass({ moveUp })} />
        <span className="muted st-small">{MOVE_UP_HELP[klass.moveUp.kind]}</span>
      </div>
    </section>
  );
}

// ---- Word lists (nothing to change here) ------------------------------------
function ListsSection() {
  return (
    <section id="lists" className="card st-card" aria-labelledby="st-h-lists">
      <h2 id="st-h-lists" className="h st-h2" tabIndex={-1}>Word lists</h2>
      <ul className="st-lists">
        {LISTS.map((l) => (
          <li key={l.id} className="st-list"><Pill tone={TONE[l.band]}>{l.name}</Pill><span className="st-list-sets">{setRangeLabel(l.firstSet, l.lastSet)}</span><span className="muted st-small">{l.wordCount} words</span></li>
        ))}
      </ul>
      <p className="muted st-small">Every class uses the same three lists, in sets of ten. Each child works through them at their own pace.</p>
    </section>
  );
}

// ---- Appearance -------------------------------------------------------------
const THEMES: Option<Theme>[] = [{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "device", label: "Match my device" }];

const HANDS: Option<Handwriting>[] = [{ value: "print", label: "Print letters" }, { value: "joined", label: "Joined handwriting" }];

function LookSection() {
  const { klass } = useAppState();
  if (!klass) return null;
  return (
    <section id="look" className="card st-card" aria-labelledby="st-h-look">
      <h2 id="st-h-look" className="h st-h2" tabIndex={-1}>Appearance</h2>
      <Choice<Theme> label="Theme" value={klass.theme} options={THEMES} onChange={(theme) => store.updateClass({ theme })} />
      <label className="st-toggle">Reduce motion (celebrations become a simple tick)
        <input type="checkbox" className="st-check" checked={klass.reduceMotion} onChange={(e) => store.updateClass({ reduceMotion: e.target.checked })} />
      </label>
      <Choice<Handwriting> label="Letters on printed sheets" value={klass.handwriting === "joined" ? "joined" : "print"} options={HANDS} onChange={(handwriting) => store.updateClass({ handwriting })} />
      <p className="st-hand" aria-hidden="true"><span className="w" data-hand={klass.handwriting === "joined" ? "joined" : "print"}>because</span></p>
      <p className="muted st-small">This is the usual style for the sheets children write on and read: practice sheets, booklets, check sheets, flash cards, bingo and the word of the day. Each of those has a tick box to print that one in the other style. The writing lines are redrawn to fit. Wordsearch grids, the dictation script and everything on screen stay in print letters.</p>
    </section>
  );
}

// ---- Your data --------------------------------------------------------------
type Hub = { classes: HubClass[]; pick: number; file: string };

function DataSection() {
  const { klass, children, sync } = useAppState();
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [incoming, setIncoming] = useState<{ backup: SpelljarBackup; file: string } | null>(null);
  const [hub, setHub] = useState<Hub | null>(null);
  const [restoreProblem, setRestoreProblem] = useState("");
  const [hubProblem, setHubProblem] = useState("");
  const [done, setDone] = useState("");
  const restoreRef = useRef<HTMLInputElement>(null);
  const hubRef = useRef<HTMLInputElement>(null);
  if (!klass) return null;

  const here = `${klass.name} (${pupils(children.length)})`;
  const readJson = async (file: File) => JSON.parse(await file.text()) as unknown;

  const chooseRestore = async (file: File | undefined) => {
    if (!file) return;
    setRestoreProblem(""); setHubProblem(""); setDone(""); setIncoming(null); setHub(null);
    try { setIncoming({ backup: checkDownload(await readJson(file)), file: file.name }); }
    catch (e) { setRestoreProblem(messageOf(e)); }
  };
  const doRestore = () => {
    if (!incoming) return;
    try { store.restore(incoming.backup); setDone(`Restored ${incoming.backup.class?.name ?? "the class"} from ${incoming.file}.`); }
    catch (e) { setRestoreProblem(messageOf(e)); }
    setIncoming(null);
  };

  const chooseHub = async (file: File | undefined) => {
    if (!file) return;
    setRestoreProblem(""); setHubProblem(""); setDone(""); setIncoming(null); setHub(null);
    try {
      const classes = parseHubBackup(await readJson(file));
      if (classes.length === 0) throw new Error("That backup has no classes with pupils in it.");
      setHub({ classes, pick: 0, file: file.name });
    } catch (e) { setHubProblem(messageOf(e)); }
  };
  const hubResult = hub ? importHubClass(hub.classes[hub.pick]) : null;
  const report: HubImportReport | null = hubResult?.report ?? null;
  const hubTooBig = !!report && report.pupils > MAX_PUPILS;
  const doHub = () => {
    if (!hub || !hubResult) return;
    const keep = { theme: klass.theme, reduceMotion: klass.reduceMotion, ...(klass.handwriting ? { handwriting: klass.handwriting } : {}) }; // how this device looks is not the Hub's to change
    try {
      store.restore(hubResult.backup);
      store.updateClass(keep);
      setDone(`Brought ${hubResult.backup.class?.name ?? "the class"} across from Classroom Hub: ${pupils(hubResult.report.pupils)}, ${hubResult.report.marks} marks.`);
    } catch (e) { setHubProblem(messageOf(e)); }
    setHub(null);
  };


  return (
    <section id="data" className="card st-card" aria-labelledby="st-h-data">
      <div className="st-data-top">
        <div className="st-data-head">
          <h2 id="st-h-data" className="h st-h2" tabIndex={-1}>Your data</h2>
          <span className="muted st-lede">Download every mark as a file to keep, or remove this class at the end of the year.</span>
        </div>
        <span className="st-btns">
          <Button variant="plain" onClick={downloadMarks}>Download marks</Button>
          <Button id="st-remove-class" variant="plain" className="st-danger" aria-expanded={confirmRemove} onClick={() => setConfirmRemove(!confirmRemove)}>Remove class…</Button>
        </span>
      </div>

      {confirmRemove ? (
        <Confirm title={`Remove ${klass.name}?`} danger onCancel={() => { setConfirmRemove(false); document.getElementById("st-remove-class")?.focus(); }}>
          <p className="st-confirm-text">This removes the class, its {pupils(children.length)}, every test and every mark from this device{sync.status === "local" ? "" : " and from your StoryJar account"}. It cannot be undone. Spelljar then goes back to “Add your class to begin”.</p>
          <span className="st-btns">
            <Button variant="plain" onClick={downloadMarks}>Download marks first</Button>
            <Button variant="plain" onClick={() => setConfirmRemove(false)}>Keep the class</Button>
            <Button variant="plain" className="st-danger" onClick={() => void removeClassEverywhere().then((ok) => { if (!ok) setDone("The class could not be removed from StoryJar just now, so nothing was removed. Try again when you are online."); })}>Yes, remove this class</Button>
          </span>
        </Confirm>
      ) : null}

      <p className="st-status" role="status">{done}</p>

      <div className="st-sub">
        <h3 className="st-h3">Where marks are kept</h3>
        <SyncPanel context="settings" />
      </div>

      <div className="st-sub">
        <div className="st-sub-row">
          <div className="st-sub-head">
            <h3 className="st-h3">Restore from a download</h3>
            <p className="muted st-sub-text">Put back a file made with Download marks, on this or another device.</p>
          </div>
          <input ref={restoreRef} type="file" accept=".json,application/json" className="sr-only" tabIndex={-1} aria-label="Spelljar download file"
            onChange={(e) => { void chooseRestore(e.target.files?.[0]); e.target.value = ""; }} />
          <Button variant="plain" onClick={() => restoreRef.current?.click()}>Restore from a download…</Button>
        </div>
        {restoreProblem ? <p className="st-problem" role="alert">{restoreProblem}</p> : null}
        {incoming ? (
          <Confirm title={`Replace what is on this device with ${incoming.backup.class?.name ?? "this class"}?`} danger onCancel={() => setIncoming(null)}>
            <p className="st-confirm-text">{incoming.file} holds {incoming.backup.class?.name} with {pupils(incoming.backup.children?.length ?? 0)}. Restoring it replaces {here} and all its marks on this device.</p>
            <span className="st-btns">
              <Button variant="plain" onClick={downloadMarks}>Download marks first</Button>
              <Button variant="plain" onClick={() => setIncoming(null)}>Cancel</Button>
              <Button variant="plain" className="st-danger" onClick={doRestore}>Replace with this download</Button>
            </span>
          </Confirm>
        ) : null}
      </div>

      <div className="st-sub">
        <StoryJarImport mode="add" />
      </div>

      <div className="st-sub">
        <div className="st-sub-row">
          <div className="st-sub-head">
            <h3 className="st-h3">Bring a class across from Classroom Hub</h3>
            <p className="muted st-sub-text">Choose a Classroom Hub backup file. Spelljar takes first names and spelling marks, and nothing else.</p>
          </div>
          <input ref={hubRef} type="file" accept=".json,application/json" className="sr-only" tabIndex={-1} aria-label="Classroom Hub backup file"
            onChange={(e) => { void chooseHub(e.target.files?.[0]); e.target.value = ""; }} />
          <Button variant="plain" onClick={() => hubRef.current?.click()}>Choose a Hub backup…</Button>
        </div>
        {hubProblem ? <p className="st-problem" role="alert">{hubProblem}</p> : null}
        {hub && hubResult && report ? (
          <Confirm title={`Replace what is on this device with ${hub.classes[hub.pick].name}?`} danger onCancel={() => setHub(null)}>
            {hub.classes.length > 1 ? (
              <div className="st-group"><span className="st-strong">{hub.file} holds {hub.classes.length} classes. Which one?</span>
                <Choice<number> label="Class to bring across" value={hub.pick} onChange={(pick) => setHub({ ...hub, pick })}
                  options={hub.classes.map((c, i) => ({ value: i, label: `${c.name} · ${pupils(c.pupils.length)}` }))} />
              </div>
            ) : null}
            <dl className="st-report">
              <div><dt>Pupils</dt><dd className="h">{report.pupils}</dd></div>
              <div><dt>Marks</dt><dd className="h">{report.marks}</dd></div>
              <div><dt>Test days</dt><dd className="h">{report.testDays}</dd></div>
            </dl>
            {report.notes.length ? <ul className="st-notes">{report.notes.map((n) => <li key={n}>{n}</li>)}</ul> : null}
            {hubTooBig ? <p className="st-problem" role="alert">A Spelljar class can have up to {MAX_PUPILS} pupils, and this one has {report.pupils}. Split it in Classroom Hub first.</p> : null}
            <p className="st-confirm-text">Bringing it across replaces {here} and all its marks on this device.</p>
            <span className="st-btns">
              <Button variant="plain" onClick={downloadMarks}>Download marks first</Button>
              <Button variant="plain" onClick={() => setHub(null)}>Cancel</Button>
              <Button variant="plain" className="st-danger" disabled={hubTooBig || report.pupils === 0} onClick={doHub}>Replace with this class</Button>
            </span>
          </Confirm>
        ) : null}
      </div>
    </section>
  );
}

// ---- the page ---------------------------------------------------------------
export function Settings() {
  const [current, setCurrent] = useState("class");
  const go = (id: string) => {
    setCurrent(id);
    document.getElementById(id)?.scrollIntoView({ block: "start" });
    document.getElementById(`st-h-${id}`)?.focus({ preventScroll: true });
  };
  return (
    <Page className="st-page">
      <nav aria-label="Settings" className="st-nav">
        <h1 className="h st-h1">Settings</h1>
        <div className="st-nav-links">
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="navl" aria-current={current === s.id ? "location" : undefined} onClick={(e) => { e.preventDefault(); go(s.id); }}>{s.label}</a>
          ))}
        </div>
      </nav>
      <div className="st-main">
        <ClassSection />
        <TestsSection />
        <ListsSection />
        <LookSection />
        <DataSection />
      </div>
    </Page>
  );
}
