// Signing out. Spelljar has no accounts of its own: this ends the teacher's StoryJar session on
// this browser, and the class comes off the device with it (it stays in the account and opens
// again at the next sign-in). So it is one press, unless something on the device has not reached
// the account yet: then the teacher is told what would be lost, and chooses.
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
  const out = async () => { setBusy(true); try { await sync.signOut(); } finally { setBusy(false); setAsking(false); } };

  // Nothing on this device to leave behind.
  if (!klass) return <Button variant="plain" className={quiet ? "sji-quiet" : ""} disabled={busy} onClick={() => void out()}>Sign out</Button>;

  const risk = state.kind === "choose" ? `${klass.name} has not reached your StoryJar account, so signing out now deletes it for good. Use “Download marks” first if you want a copy.`
    : saved.pending > 0 ? `${saved.pending} ${saved.pending === 1 ? "change has" : "changes have"} not reached your StoryJar account yet. Spelljar tries once more as you sign out; any that still can’t be sent are lost.`
    : null;
  return (
    <div className="sji">
      <p className="muted sji-text">Signing out takes {klass.name} off this device. It stays in your StoryJar account and opens again when you sign in.</p>
      <div className="sji-actions sji-actions--start">
        {risk ? <Button variant="plain" aria-expanded={asking} disabled={busy} onClick={() => setAsking(!asking)}>Sign out…</Button>
          : <Button variant="plain" disabled={busy} onClick={() => void out()}>Sign out</Button>}
      </div>
      {risk && asking ? (
        <div className="sji-pick" role="group" aria-label="Sign out">
          <p className="sji-text">{risk}</p>
          <div className="sji-actions">
            <Button variant="plain" disabled={busy} onClick={() => setAsking(false)}>Stay signed in</Button>
            <Button variant="plain" className="st-danger" disabled={busy} onClick={() => void out()}>Sign out anyway</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
