// "Your StoryJar account" in Settings. There are two states and no third (SPEC §4.9, decided
// 12 December 2026): signed in, with the class kept in the account; or signed out, which is the
// sign-in screen and never this panel. What is left to say here is who is signed in and whether
// the last few marks have reached the account yet.
import { sync, useAppState } from "../data/app";
import { useSyncState } from "../data/sync";
import { SignOut } from "./SignOut";
import { Button } from "./ui";
import "./storyjar-import.css";

export function SyncPanel() {
  const state = useSyncState(sync);
  const { sync: saved } = useAppState();

  if (state.kind === "signedOut") return null; // the app shows the sign-in screen instead
  if (state.kind === "checking") return <p className="st-sub-text" role="status">Checking your StoryJar account…</p>;
  if (state.kind === "unavailable") {
    return (
      <div className="sji">
        <p className="st-sub-text" role="status"><strong>StoryJar can’t be reached just now.</strong> Marks are saved on this device and go to your account when it can.</p>
        <div className="sji-actions sji-actions--start"><Button variant="plain" onClick={() => void sync.refresh()}>Try again</Button></div>
      </div>
    );
  }

  const who = <strong>Signed in as {state.teacher || "a StoryJar teacher"}.</strong>;
  if (state.kind === "choose") {
    // Signed in, and the class has not reached the account: only ever for a moment, or with a reason.
    return (
      <div className="sji">
        <p className="st-sub-text" role="status">{who} {state.problem ? "This class is not in your StoryJar account yet." : "Saving this class to your StoryJar account…"}</p>
        {state.problem ? <p className="sji-note" role="alert">{state.problem}</p> : null}
        {state.problem ? <div className="sji-actions sji-actions--start"><Button variant="plain" onClick={() => void sync.refresh()}>Try again</Button></div> : null}
        <SignOut />
      </div>
    );
  }

  const line = state.problem ? state.problem
    : saved.status === "pending" ? `${saved.pending} ${saved.pending === 1 ? "change is" : "changes are"} on the way to your StoryJar account.`
    : saved.status === "offline" ? "You are offline. Marks are saved on this device and go to your StoryJar account when you are back online."
    : "This class and every mark are in your StoryJar account, in step with your other devices.";
  return (
    <div className="sji">
      <p className="st-sub-text" role="status">{who} {line}</p>
      <SignOut />
    </div>
  );
}

/** Removes the class from the teacher's StoryJar account and from this device. False, and nothing removed, if the account could not be reached. */
export async function removeClassEverywhere(): Promise<boolean> {
  return sync.removeClass();
}
