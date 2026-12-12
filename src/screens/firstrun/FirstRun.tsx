// Sign-up and first run (SPEC §4.9). design-handoff/reference/S-SignIn-L/P,
// S-FirstRun-L/P and P-Signup.
//
//   Step 1  Register / Sign in. "Continue with StoryJar" is the main action.
//           Spelljar has no accounts of its own, so the email route hands off
//           to StoryJar's own pages: no password is typed into Spelljar.
//   Step 2  Add your class: the teacher's StoryJar classes first, then
//           "Type or paste names" and "Import a spreadsheet".
//   Done    "{Class} is in" (Welcome).
//
// A teacher whose account already keeps a Spelljar class goes straight in.
// No Shell here: there is nowhere to navigate to until a class exists.
import { tidyName } from "../settings/Settings";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Button } from "../../components/ui";
import { store, sync } from "../../data/app";
import { cleanNames } from "../../data/store";
import { STORYJAR_FORGOTTEN, STORYJAR_REGISTER, STORYJAR_SIGN_IN, fetchStoryJarClasses, type StoryJarClass } from "../../data/storyjar";
import { useSyncState, type AccountClass } from "../../data/sync";
import { dismissWelcome, welcomeClass, type Added } from "./welcome";
import { AccountClasses } from "../../components/AccountClasses";
import { SignOut } from "../../components/SignOut";
import "./firstrun.css";

export const MAX_PUPILS = 40;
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

const childCount = (n: number) => `${n.toLocaleString("en-GB")} ${n === 1 ? "pupil" : "pupils"}`;

/** Makes the class, keeps it in the teacher's account, and shows "{Class} is in". */
function addClass(input: { name: string; yearGroup: string; firstNames: string[] }) {
  store.createClass(input);
  welcomeClass({ name: input.name, count: input.firstNames.length });
  void sync.keepThisClass(); // the teacher signed in to get here: marks follow them to every device
}

// ---- shared pieces ------------------------------------------------------------

function Jar({ big = false }: { big?: boolean }) {
  return <span className={`logo-jar${big ? " fr-bigjar" : ""}`} aria-hidden="true"><span className="logo-lid" /><span className="logo-body"><i /><i /><i /></span></span>;
}
function Brand() { return <span className="logo fr-brand"><Jar /><span className="logo-word">spelljar</span></span>; }
function StoryJarMark() { return <span className="fr-sjmark" aria-hidden="true"><span /></span>; }

function Steps({ step }: { step: 1 | 2 }) {
  return (
    <p className="fr-stepline">
      <span className="fr-dots" aria-hidden="true"><span data-on="true" data-wide={step === 1 ? "true" : undefined} /><span data-on={step === 2 ? "true" : undefined} data-wide={step === 2 ? "true" : undefined} /></span>
      <span className="muted">Step {step} of 2 · {step === 1 ? "Your account" : "Your class"}</span>
    </p>
  );
}

function Rule({ children }: { children: ReactNode }) { return <p className="fr-rule"><span aria-hidden="true" />{children}<span aria-hidden="true" /></p>; }

function Layout({ intro, children }: { intro: ReactNode; children: ReactNode }) {
  return (
    <main className="fr">
      <div className="fr-intro">{intro}</div>
      <div className="card fr-card">{children}</div>
    </main>
  );
}

function Holding({ text }: { text: string }) {
  return <main className="fr fr--centre" aria-busy="true"><Jar big /><p className="muted" role="status">{text}</p></main>;
}

function SignedIn() {
  return <span className="fr-signedrow"><span className="fr-signed"><span aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>Signed in with StoryJar</span><SignOut quiet /></span>;
}

// ---- the gate -------------------------------------------------------------------

export function FirstRun() {
  const state = useSyncState(sync);
  if (state.kind === "checking") return <Holding text="Opening Spelljar…" />;
  if (state.kind === "signedOut" || state.kind === "unavailable") return <SignIn unreachable={state.kind === "unavailable"} waiting={store.getState().klass?.name} />;
  if (state.kind === "choose" && state.classes.length > 0) return <Returning classes={state.classes} problem={state.problem} />;
  return <AddClass problem={state.problem} />;
}

// ---- step 1: register or sign in -----------------------------------------------

/** `waiting`: a class is still on this device (the session lapsed). It opens again, marks and all, on sign-in. */
function SignIn({ unreachable, waiting }: { unreachable: boolean; waiting?: string }) {
  const [tab, setTab] = useState<"register" | "signin">(waiting ? "signin" : "register");
  const tabs = useRef<HTMLDivElement>(null);
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const next = tab === "register" ? "signin" : "register";
    setTab(next);
    tabs.current?.querySelector<HTMLButtonElement>(`#fr-tab-${next}`)?.focus();
  };
  return (
    <Layout intro={<>
      <Brand />
      <h1 className="h fr-h1">Weekly spellings, sorted in sets of ten</h1>
      <p className="fr-lead">Plan a test, mark the class in minutes, and see who is ready to move up.</p>
    </>}>
      {waiting ? null : <Steps step={1} />}
      <div className="fr-tabs" role="tablist" aria-label="Account" ref={tabs} onKeyDown={onKey}>
        <button type="button" role="tab" id="fr-tab-register" aria-controls="fr-panel" aria-selected={tab === "register"} tabIndex={tab === "register" ? 0 : -1} className="h fr-tab" onClick={() => setTab("register")}>Register</button>
        <button type="button" role="tab" id="fr-tab-signin" aria-controls="fr-panel" aria-selected={tab === "signin"} tabIndex={tab === "signin" ? 0 : -1} className="h fr-tab" onClick={() => setTab("signin")}>Sign in</button>
      </div>
      <div className="fr-panel" role="tabpanel" id="fr-panel" aria-labelledby={`fr-tab-${tab}`}>
        {waiting ? <p className="fr-note" role="status">You have been signed out. Sign in to open {waiting} again: marks made on this device are safe and go to your account as you do.</p> : null}
        {unreachable ? <p className="fr-error" role="alert">Spelljar can’t reach StoryJar just now. Check your connection and <button type="button" className="fr-inline" onClick={() => void sync.refresh()}>try again</button>.</p> : null}
        <a className="btn fr-sj" href={STORYJAR_SIGN_IN}><StoryJarMark />Continue with StoryJar</a>
        <p className="muted fr-cap">Use your StoryJar login. Your StoryJar classes can come straight across.</p>
        {tab === "register" ? <>
          <Rule>or register with your email</Rule>
          <p className="fr-handoff">Spelljar uses StoryJar accounts, so one login covers both. Register with your school email on StoryJar, then come back to Spelljar.</p>
          <a className="btn b-blue fr-wide" href={STORYJAR_REGISTER}>Create account</a>
        </> : <>
          <Rule>or sign in with your email</Rule>
          <p className="fr-handoff">Your school email and password are your StoryJar ones. You sign in on StoryJar and come straight back here.</p>
          <a className="btn b-blue fr-wide" href={STORYJAR_SIGN_IN}>Sign in</a>
          <a className="fr-forgot" href={STORYJAR_FORGOTTEN}>Forgotten your password?</a>
        </>}
      </div>
    </Layout>
  );
}

// ---- returning teachers ---------------------------------------------------------

/** The account already keeps a Spelljar class: open it and go straight to Check. */
function Returning({ classes, problem }: { classes: AccountClass[]; problem?: string }) {
  const only = classes.length === 1 ? classes[0] : null;
  const [another, setAnother] = useState(false);
  const opened = useRef(false);
  useEffect(() => {
    if (!only || problem || opened.current) return;
    opened.current = true;
    void sync.openAccountClass(only.id);
  }, [only, problem]);

  if (another) return <AddClass onBack={() => setAnother(false)} />;
  if (only && !problem) return <Holding text={`Opening ${only.name}…`} />;
  return (
    <Layout intro={<>
      <Brand />
      <SignedIn />
      <h1 className="h fr-h1">Welcome back</h1>
      <p className="fr-lead">Choose the class to open on this device.</p>
    </>}>
      <h2 className="h fr-h2">Your Spelljar classes</h2>
      {problem ? <p className="fr-error" role="alert">{problem}</p> : null}
      <AccountClasses classes={classes} onOpen={(id) => void sync.openAccountClass(id)} />
      <Rule>or</Rule>
      <Button variant="plain" className="fr-wide" onClick={() => setAnother(true)}>Add another class</Button>
    </Layout>
  );
}

// ---- step 2: add your class -----------------------------------------------------

type Found = { at: "loading" } | { at: "ready"; classes: StoryJarClass[] } | { at: "failed"; message: string };

function AddClass({ problem, onBack }: { problem?: string; onBack?: () => void }) {
  const [found, setFound] = useState<Found>({ at: "loading" });
  const [pick, setPick] = useState(0);
  const [typing, setTyping] = useState(false);
  const [sheet, setSheet] = useState<{ names: string[]; note: string } | null>(null);
  const [sheetError, setSheetError] = useState("");
  const sheetInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    void fetchStoryJarClasses().then((r) => {
      if (!live) return;
      setFound(r.ok ? { at: "ready", classes: r.value.filter((c) => c.pupils.length > 0) } : { at: "failed", message: r.message });
    });
    return () => { live = false; };
  }, []);

  async function onSheet(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file) return;
    setSheetError("");
    try {
      const names = namesFromSheet(await file.text());
      if (names.length === 0) { setSheetError(`No names were found in ${file.name}. Save the spreadsheet as a CSV file with the first names in the first column, one per row.`); return; }
      setSheet({ names, note: `Found ${names.length.toLocaleString("en-GB")} ${names.length === 1 ? "name" : "names"} in ${file.name}. First names only were kept. Check the list, then add your class.` });
      setTyping(true);
    } catch { setSheetError(`Spelljar could not read ${file.name}. Save the spreadsheet as a CSV file and try again.`); }
  }
  const fileInput = <input ref={sheetInput} type="file" accept=".csv,.txt,text/csv,text/plain" className="sr-only" tabIndex={-1} aria-hidden="true" data-fr-file="sheet" onChange={onSheet} />;
  const importSheet = () => sheetInput.current?.click();

  if (found.at === "loading") return <Holding text="Looking for your StoryJar classes…" />;

  const classes = found.at === "ready" ? found.classes : [];
  const hasStoryJar = classes.length > 0;
  const chosen = classes[Math.min(pick, classes.length - 1)];
  const tooMany = !!chosen && chosen.pupils.length > MAX_PUPILS;

  if (typing || !hasStoryJar) {
    return (
      <Layout intro={<>
        <Brand />
        <SignedIn />
        <h1 className="h fr-h1">Add your class</h1>
        <p className="fr-lead">Type or paste first names from your register. Everyone starts on set 1 until a first check finds their set.</p>
      </>}>
        <Steps step={2} />
        {problem ? <p className="fr-error" role="alert">{problem}</p> : null}
        {found.at === "failed" ? <p className="fr-note" role="status">{found.message} You can still type or paste your class in.</p> : null}
        <PasteForm key={sheet?.note ?? "typed"} initialNames={sheet?.names ?? []} note={sheet?.note} error={sheetError}>
          <div className="fr-pair">
            <Button variant="plain" onClick={importSheet}>Import a spreadsheet</Button>
            {hasStoryJar ? <Button variant="plain" onClick={() => setTyping(false)}><StoryJarMark />StoryJar classes</Button>
              : onBack ? <Button variant="plain" onClick={onBack}>Back</Button> : null}
          </div>
        </PasteForm>
        {fileInput}
      </Layout>
    );
  }

  return (
    <Layout intro={<>
      <Brand />
      <SignedIn />
      <h1 className="h fr-h1">Add your class</h1>
      <p className="fr-lead">Pick a class from StoryJar. Spelljar takes the class name and first names, and nothing else. Everyone starts on set 1 until a first check finds their set.</p>
    </>}>
      <Steps step={2} />
      <h2 className="h fr-h2" id="fr-sj-h">Your StoryJar classes</h2>
      {problem ? <p className="fr-error" role="alert">{problem}</p> : null}
      <div className="fr-classes" role="radiogroup" aria-labelledby="fr-sj-h">
        {classes.map((c, i) => (
          <label key={c.id} className="fr-class" data-on={c === chosen ? "true" : undefined}>
            <input type="radio" name="fr-sjclass" checked={c === chosen} onChange={() => setPick(i)} />
            <span className="fr-class-text"><span className="h fr-class-name">{c.name}</span><span className="muted">{childCount(c.pupils.length)}</span></span>
          </label>
        ))}
      </div>
      {tooMany ? <p className="fr-error" role="alert">A Spelljar class can have up to {MAX_PUPILS} pupils. {chosen.name} has {chosen.pupils.length}.</p> : null}
      <Button className="fr-wide" disabled={tooMany} onClick={() => addClass({ name: chosen.name, yearGroup: chosen.yearGroup, firstNames: chosen.pupils })}>Add {chosen.name}</Button>
      <Rule>not on StoryJar?</Rule>
      {sheetError ? <p className="fr-error" role="alert">{sheetError}</p> : null}
      <div className="fr-pair">
        <Button variant="plain" onClick={() => setTyping(true)}>Type or paste names</Button>
        <Button variant="plain" onClick={importSheet}>Import a spreadsheet</Button>
      </div>
      {onBack ? <button type="button" className="fr-forgot fr-inline" onClick={onBack}>Back to your Spelljar classes</button> : null}
      {fileInput}
    </Layout>
  );
}

function PasteForm({ initialNames, note, error, children }: { initialNames: string[]; note?: string; error?: string; children: ReactNode }) {
  const [name, setName] = useState("");
  const [year, setYear] = useState("");
  const [yearChosen, setYearChosen] = useState(false);
  const [namesText, setNamesText] = useState(initialNames.join("\n"));
  const [errors, setErrors] = useState<{ name?: string; names?: string }>({});
  const tidied = cleanNames(namesText.split("\n")).map(tidyName);
  const firstNames = tidied.map((t) => t.name).filter(Boolean);
  const shortened = tidied.some((t) => t.trimmed);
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
    else if (count > MAX_PUPILS) next.names = `A Spelljar class can have up to ${MAX_PUPILS} pupils. This list has ${count}.`;
    setErrors(next);
    if (next.name || next.names) { document.getElementById(next.name ? "fr-name" : "fr-names")?.focus(); return; }
    addClass({ name: name.trim(), yearGroup: year, firstNames });
  }
  return (
    <form className="fr-form" onSubmit={submit} noValidate>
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
        <textarea id="fr-names" className="fr-input fr-names" rows={6} value={namesText} onChange={(e) => { setNamesText(e.target.value); if (errors.names) setErrors((x) => ({ ...x, names: undefined })); }}
          placeholder={"Maya\nOliver\nAmelia\n…"} spellCheck={false} autoCapitalize="words"
          aria-invalid={errors.names ? true : undefined} aria-describedby={`fr-names-hint${errors.names ? " fr-names-err" : ""}`} />
        <span className="muted fr-hint" id="fr-names-hint">{shortened ? "First names only: surnames will be shortened to one initial." : "First names only. Spelljar never asks for surnames or photos."}</span>
      </label>
      {errors.names ? <p className="fr-error" id="fr-names-err" role="alert">{errors.names}</p> : null}
      {note ? <p className="fr-note" role="status">{note}</p> : null}
      {error ? <p className="fr-error" role="alert">{error}</p> : null}
      <Button type="submit" className="fr-wide">{count ? `Add ${childCount(count)}` : "Add your class"}</Button>
      {children}
    </form>
  );
}

// ---- done -----------------------------------------------------------------------

/** "{Class} is in". Shown once, in place of the app, straight after a class is added. */
export function Welcome({ added }: { added: Added }) {
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => { h.current?.focus(); }, []);
  return (
    <main className="fr fr--centre">
      <Jar big />
      <h1 className="h fr-h1 fr-done-h" tabIndex={-1} ref={h}>{added.name} is in</h1>
      <p className="fr-lead">{childCount(added.count)} added. Next, find out which set each child is on.</p>
      <div className="fr-done-actions">
        <Link className="btn b-blue" to="/plan" onClick={dismissWelcome}>Plan your first test</Link>
        <Link className="btn b-plain" to="/?mode=check" onClick={dismissWelcome}>Start with 1:1 checks</Link>
      </div>
    </main>
  );
}
