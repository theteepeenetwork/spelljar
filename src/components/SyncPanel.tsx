// "Where marks are kept": this device, and (if the teacher chooses) their
// StoryJar account, so a phone and a laptop show the same class. Used in
// Settings and, for a teacher who already keeps a class in StoryJar, on first run.
import { useState } from "react";
import { store, sync, useAppState } from "../data/app";
import { STORYJAR_SIGN_IN } from "../data/storyjar";
import { useSyncState } from "../data/sync";
import { AccountClasses } from "./AccountClasses";
import { SignOut } from "./SignOut";
import { Button } from "./ui";
import "./storyjar-import.css";

export function SyncPanel({ context }: { context: "settings" | "firstrun" }) {
  const state = useSyncState(sync);
  const { klass, sync: saved } = useAppState();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null); // id of the account class about to replace this device's class
  const [stopping, setStopping] = useState(false);
  const run = async (fn: () => Promise<unknown>) => { setBusy(true); try { await fn(); } finally { setBusy(false); setConfirm(null); setStopping(false); } };

  // First run only has something to say to a teacher who can open a class from their account.
  if (context === "firstrun") {
    if (state.kind === "signedOut") return <p className="muted sji-text">Already use Spelljar on another device? <a href={STORYJAR_SIGN_IN}>Sign in with StoryJar</a> to open your class here.</p>;
    if (state.kind !== "choose" || state.classes.length === 0) return null;
    return (
      <div className="sji">
        <div>
          <h3 className="sji-title">Open a class from your StoryJar account</h3>
          <p className="muted sji-text">Signed in as {state.teacher}. The class, its tests and every mark come across, and stay in step with your other devices.</p>
        </div>
        <AccountClasses classes={state.classes} disabled={busy} onOpen={(id) => void run(() => sync.openAccountClass(id))} />
        {state.problem ? <p className="sji-note" role="alert">{state.problem}</p> : null}
      </div>
    );
  }

  const device = <strong>Saved on this device.</strong>;
  if (state.kind === "checking") return <p className="st-sub-text">{device}</p>;
  if (state.kind === "unavailable") return <p className="st-sub-text">{device} Download your marks now and then to keep a copy.</p>;
  if (state.kind === "signedOut") {
    return (
      <div className="sji">
        <p className="st-sub-text">{device} Sign in with StoryJar to keep this class in your account too, so marks made on a phone show on your laptop.</p>
        <div className="sji-actions sji-actions--start"><a className="btn b-plain" href={STORYJAR_SIGN_IN}>Sign in with StoryJar</a></div>
      </div>
    );
  }

  if (state.kind === "linked") {
    const line = state.problem ? state.problem
      : saved.status === "synced" ? `And kept in your StoryJar account (${state.teacher}), in step with your other devices.`
      : saved.status === "pending" ? `${saved.pending} ${saved.pending === 1 ? "change is" : "changes are"} on the way to your StoryJar account.`
      : saved.status === "offline" ? "You are offline. Marks will go to your StoryJar account when you are back online."
      : `And kept in your StoryJar account (${state.teacher}).`;
    return (
      <div className="sji">
        <p className="st-sub-text" role="status">{device} {line}</p>
        {stopping ? (
          <div className="sji-pick" role="group" aria-label="Stop keeping this class in StoryJar">
            <p className="sji-text">This deletes the class, its pupils’ first names and every mark from your StoryJar account. The copy on this device stays. Your other devices keep their own copies but stop being updated.</p>
            <div className="sji-actions">
              <Button variant="plain" disabled={busy} onClick={() => setStopping(false)}>Keep it in StoryJar</Button>
              <Button variant="plain" className="st-danger" disabled={busy} onClick={() => void run(() => sync.removeFromAccount())}>Yes, delete it from StoryJar</Button>
            </div>
          </div>
        ) : <div className="sji-actions sji-actions--start"><Button variant="plain" aria-expanded={false} onClick={() => setStopping(true)}>Stop keeping it in StoryJar…</Button></div>}
        <SignOut />
      </div>
    );
  }

  // Signed in, and this device's class is not in the account yet: the teacher chooses. Nothing is sent until they do.
  const replacing = state.classes.find((c) => c.id === confirm);
  return (
    <div className="sji">
      <p className="st-sub-text">{device} You are signed in to StoryJar as {state.teacher}. Keep this class in your account too and marks made on a phone show on your laptop.</p>
      <p className="muted sji-text">StoryJar would hold the class name, first names, tests and marks. Nothing is sent until you choose.</p>
      <div className="sji-actions sji-actions--start">
        {klass ? <Button disabled={busy} onClick={() => void run(() => sync.keepThisClass())}>Keep {klass.name} in my StoryJar account</Button> : null}
        {state.classes.map((c) => <Button key={c.id} variant="plain" disabled={busy} aria-expanded={confirm === c.id} onClick={() => (klass ? setConfirm(c.id) : void run(() => sync.openAccountClass(c.id)))}>Use {c.name} from StoryJar…</Button>)}
      </div>
      {replacing && klass ? (
        <div className="sji-pick" role="group" aria-label={`Use ${replacing.name} from StoryJar`}>
          <p className="sji-text">This replaces {klass.name} on this device with {replacing.name} from your StoryJar account. Marks that are only on this device will be lost: use “Download marks” first if you want a copy.</p>
          <div className="sji-actions">
            <Button variant="plain" disabled={busy} onClick={() => setConfirm(null)}>Cancel</Button>
            <Button variant="plain" className="st-danger" disabled={busy} onClick={() => void run(() => sync.openAccountClass(replacing.id))}>Replace with {replacing.name}</Button>
          </div>
        </div>
      ) : null}
      {state.problem ? <p className="sji-note" role="alert">{state.problem}</p> : null}
      <SignOut />
    </div>
  );
}

/** Removes the class from this device and, when it is kept in StoryJar, from the account too. */
export async function removeClassEverywhere(): Promise<boolean> {
  if (sync.getState().kind === "linked" && !(await sync.removeFromAccount())) return false;
  store.removeClass();
  store.clearDirty();
  return true;
}
