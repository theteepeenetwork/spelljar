// Signing out. Spelljar has no accounts of its own: this ends the teacher's StoryJar session on
// this browser. A class on the device stays there unless the teacher asks for it to go, which is
// what a shared computer needs, so the choice is put to them every time there is a class to leave.
import { useState } from "react";
import { sync, useAppState } from "../data/app";
import { useSyncState } from "../data/sync";
import { Button } from "./ui";
import "./storyjar-import.css";

export function SignOut({ quiet = false }: { quiet?: boolean }) {
  const state = useSyncState(sync);
  const { klass, sync: saved } = useAppState();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  if (state.kind !== "linked" && state.kind !== "choose") return null;
  const out = async (removeClass: boolean) => { setBusy(true); try { await sync.signOut({ removeClass }); } finally { setBusy(false); setAsking(false); } };

  // Nothing on this device to leave behind: one press.
  if (!klass) return <Button variant="plain" className={quiet ? "sji-quiet" : ""} disabled={busy} onClick={() => void out(false)}>Sign out</Button>;

  const kept = state.kind === "linked";
  const waiting = kept ? saved.pending : 0;
  const risk = !kept ? `${klass.name} is only on this device, so removing it deletes it for good. Use “Download marks” first if you want a copy.`
    : waiting > 0 ? `${waiting} ${waiting === 1 ? "change has" : "changes have"} not reached your StoryJar account yet and would be lost if you remove the class now.`
    : `${klass.name} stays in your StoryJar account either way.`;
  return (
    <div className="sji">
      <div className="sji-actions sji-actions--start"><Button variant="plain" aria-expanded={asking} disabled={busy} onClick={() => setAsking(!asking)}>Sign out…</Button></div>
      {asking ? (
        <div className="sji-pick" role="group" aria-label="Sign out">
          <p className="sji-text">This signs you out of StoryJar on this browser, Spelljar included. Is anyone else going to use this computer? If the class stays on it, they can still open Spelljar and see pupils’ first names and marks.</p>
          <p className="sji-text">{risk}</p>
          <div className="sji-actions">
            <Button variant="plain" disabled={busy} onClick={() => setAsking(false)}>Stay signed in</Button>
            <Button variant="plain" disabled={busy} onClick={() => void out(false)}>Sign out, keep the class here</Button>
            <Button variant="plain" className="st-danger" disabled={busy} onClick={() => void out(true)}>Sign out and remove the class from this device</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
