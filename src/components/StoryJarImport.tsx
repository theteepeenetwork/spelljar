// "Bring a class across from StoryJar": pick one of the signed-in teacher's
// StoryJar classes and take its first names. Used on first run (makes the
// class) and in Settings (adds pupils who are not in the class yet).
import { useState } from "react";
import { store, useAppState } from "../data/app";
import { STORYJAR_SIGN_IN, fetchStoryJarClasses, newPupils, type StoryJarClass, type StoryJarResult } from "../data/storyjar";
import { Button } from "./ui";
import "./storyjar-import.css";

export const MAX_PUPILS = 40;
type Phase = { at: "idle" } | { at: "loading" } | { at: "failed"; result: Extract<StoryJarResult<never>, { ok: false }> } | { at: "pick"; classes: StoryJarClass[]; pick: number } | { at: "done"; message: string };

export function StoryJarImport({ mode }: { mode: "create" | "add" }) {
  const { klass, children } = useAppState();
  const [phase, setPhase] = useState<Phase>({ at: "idle" });

  const load = async () => {
    setPhase({ at: "loading" });
    const result = await fetchStoryJarClasses();
    if (!result.ok) setPhase({ at: "failed", result });
    else setPhase({ at: "pick", classes: result.value.filter((c) => c.pupils.length > 0), pick: 0 });
  };

  const chosen = phase.at === "pick" ? phase.classes[phase.pick] : null;
  const existing = children.map((c) => c.firstName);
  const toAdd = chosen ? (mode === "add" ? newPupils(chosen.pupils, existing) : chosen.pupils) : [];
  const room = MAX_PUPILS - (mode === "add" ? children.length : 0);
  const tooMany = toAdd.length > room;

  const bring = () => {
    if (!chosen || toAdd.length === 0 || tooMany) return;
    if (mode === "create") store.createClass({ name: chosen.name, yearGroup: chosen.yearGroup, firstNames: toAdd });
    else store.addChildren(toAdd);
    setPhase({ at: "done", message: mode === "create" ? `${chosen.name} is ready.` : `Added ${toAdd.length} ${toAdd.length === 1 ? "pupil" : "pupils"} from ${chosen.name}.` });
  };

  return (
    <div className="sji">
      <div className="sji-head">
        <div>
          <h3 className="sji-title">{mode === "create" ? "Bring a class across from StoryJar" : "Add pupils from a StoryJar class"}</h3>
          <p className="muted sji-text">Spelljar takes the class name and first names, and nothing else.</p>
        </div>
        {phase.at === "idle" || phase.at === "done" || phase.at === "failed" ? <Button variant="plain" onClick={() => void load()}>Choose a StoryJar class…</Button> : null}
      </div>

      {phase.at === "loading" ? <p className="muted sji-text" role="status">Looking for your StoryJar classes…</p> : null}

      {phase.at === "failed" ? (
        <p className="sji-note" role="alert">
          {phase.result.message}{" "}
          {phase.result.reason === "signedOut" ? <a href={STORYJAR_SIGN_IN}>Sign in to StoryJar</a> : null}
          {phase.result.reason === "unavailable" ? "For now, paste the first names in, or import a list." : null}
        </p>
      ) : null}

      {phase.at === "pick" && phase.classes.length === 0 ? <p className="sji-note" role="status">Your StoryJar account has no classes with pupils in them yet.</p> : null}

      {phase.at === "pick" && chosen ? (
        <div className="sji-pick" role="group" aria-label="StoryJar class to bring across">
          <div className="sji-classes" role="radiogroup" aria-label="StoryJar class">
            {phase.classes.map((c, i) => (
              <button key={c.id} type="button" role="radio" aria-checked={i === phase.pick} className="sji-class" onClick={() => setPhase({ ...phase, pick: i })}>
                <span className="sji-class-name">{c.name}</span>
                <span className="muted">{c.pupils.length} {c.pupils.length === 1 ? "pupil" : "pupils"}</span>
              </button>
            ))}
          </div>
          <p className="sji-text">
            {toAdd.length === 0 ? `Everyone in ${chosen.name} is already in ${klass?.name ?? "your class"}.`
              : mode === "add" && toAdd.length < chosen.pupils.length ? `${toAdd.length} of ${chosen.pupils.length} are not in ${klass?.name ?? "your class"} yet: ${toAdd.join(", ")}.`
              : toAdd.join(", ") + "."}
          </p>
          <p className="muted sji-text">First names only. Where two pupils share a first name, one initial is kept (“Sam R”).{mode === "create" ? " Everyone starts on set 1." : " New pupils start on set 1."}</p>
          {tooMany ? <p className="sji-note" role="alert">A Spelljar class can have up to {MAX_PUPILS} pupils. {mode === "add" ? `There is room for ${Math.max(0, room)} more.` : `${chosen.name} has ${toAdd.length}.`}</p> : null}
          <div className="sji-actions">
            <Button variant="plain" onClick={() => setPhase({ at: "idle" })}>Cancel</Button>
            <Button disabled={toAdd.length === 0 || tooMany} onClick={bring}>{mode === "create" ? `Start with ${chosen.name}` : `Add ${toAdd.length} ${toAdd.length === 1 ? "pupil" : "pupils"}`}</Button>
          </div>
        </div>
      ) : null}

      {phase.at === "done" ? <p className="sji-done" role="status">{phase.message}</p> : null}
    </div>
  );
}
