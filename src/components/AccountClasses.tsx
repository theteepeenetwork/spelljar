// The Spelljar classes kept in the teacher's StoryJar account, to open one on this device or
// remove one from the account. Each says how many pupils and tests it holds, so two classes
// with the same name can be told apart, and one that cannot be opened says so.
import { useEffect, useState } from "react";
import { sync } from "../data/app";
import type { AccountClass, AccountClassSummary } from "../data/sync";
import { Button } from "./ui";
import "./storyjar-import.css";

const count = (n: number, one: string, many: string) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;
const day = (iso?: string) => { const d = iso ? new Date(iso) : null; return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString("en-GB", { day: "numeric", month: "long" }) : ""; };

function detail(c: AccountClass, s: AccountClassSummary | null | undefined): string {
  if (s === undefined) return "Checking…";
  if (s === null) return "Couldn’t be checked just now";
  const changed = day(c.updatedAt);
  const holds = `${count(s.pupils, "pupil", "pupils")} · ${count(s.tests, "test", "tests")}${changed ? ` · last changed ${changed}` : ""}`;
  return s.canOpen ? holds : `Can’t be opened: its class details are missing. ${holds}`;
}

export function AccountClasses({ classes, disabled = false, onOpen }: { classes: AccountClass[]; disabled?: boolean; onOpen: (id: string) => void }) {
  const [found, setFound] = useState<Record<string, AccountClassSummary | null>>({});
  const [removing, setRemoving] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ids = classes.map((c) => c.id).join(",");
  useEffect(() => {
    let live = true;
    for (const id of ids ? ids.split(",") : []) void sync.describeAccountClass(id).then((s) => { if (live) setFound((f) => ({ ...f, [id]: s })); });
    return () => { live = false; };
  }, [ids]);
  const remove = async (id: string) => { setBusy(true); try { await sync.deleteAccountClass(id); } finally { setBusy(false); setRemoving(null); } };

  return (
    <ul className="sji-kept">
      {classes.map((c) => {
        const s = found[c.id]; const off = disabled || busy;
        return (
          <li key={c.id} className="sji-keptrow">
            <div className="sji-kepthead">
              <div className="sji-keptname"><strong>{c.name}</strong><span className="muted" role="status">{detail(c, s)}</span></div>
              <div className="sji-actions">
                <Button variant="plain" disabled={off} aria-expanded={removing === c.id} onClick={() => setRemoving(removing === c.id ? null : c.id)} aria-label={`Remove ${c.name} from my account`}>Remove…</Button>
                <Button disabled={off || s?.canOpen === false} onClick={() => onOpen(c.id)} aria-label={`Open ${c.name}`}>Open</Button>
              </div>
            </div>
            {removing === c.id ? (
              <div className="sji-pick" role="group" aria-label={`Remove ${c.name} from my account`}>
                <p className="sji-text">This deletes {c.name}{s ? ` (${count(s.pupils, "pupil", "pupils")}, ${count(s.tests, "test", "tests")})` : ""}, its pupils’ first names and every mark from your StoryJar account. It can’t be undone. A device that already has this class keeps its own copy.</p>
                <div className="sji-actions">
                  <Button variant="plain" disabled={busy} onClick={() => setRemoving(null)}>Keep it</Button>
                  <Button variant="plain" className="st-danger" disabled={busy} onClick={() => void remove(c.id)}>Yes, delete it from StoryJar</Button>
                </div>
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
