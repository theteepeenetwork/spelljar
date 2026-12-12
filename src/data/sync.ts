// Keeping a class in the teacher's StoryJar account, so marks made on a phone
// reach the laptop (SPEC §10.2). Spelljar is served from storyjar.co.uk/spelljar,
// so StoryJar's routes are same-origin and the browser sends the session cookie
// itself: there are no tokens here.
//
// Local-first stays true. Every change is on the device before any of this
// runs, and with no signal the app carries on and sends the marks later.
//
// TWO STATES, AND NO THIRD (decided 12 December 2026). A teacher is signed in,
// and the class on the device is the one in their account; or they are signed
// out, and Spelljar shows the sign-in screen. So a class found on a device at
// sign-in goes to the account without a question, signing out takes the class
// off the device, and a class removed from the account goes from every device.
// A device never pushes over an account blind: a linked device pulls first.
import { useSyncExternalStore } from "react";
import type { SyncAdapter, SyncRecord } from "./storage";
import type { SpelljarStore } from "./store";
import { STORYJAR_API } from "./storyjar";

export interface AccountClass { id: string; name: string; updatedAt?: string; }
/** What the account holds for one class, for telling two of the same name apart before opening either. */
export interface AccountClassSummary { pupils: number; tests: number; canOpen: boolean; }
export type SyncState =
  | { kind: "checking" }
  | { kind: "unavailable" } // not running on StoryJar, or offline: device only
  | { kind: "signedOut" } // the sign-in screen, whatever is on the device
  | { kind: "choose"; teacher: string; classes: AccountClass[]; problem?: string } // signed in, no class open yet (or `problem`: it could not be saved)
  | { kind: "linked"; teacher: string; classId: string; problem?: string };

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;
interface LinkStore { get(): string | null; set(v: string | null): void; }
/** `checked`: this device has looked at the account's whole copy once, to mend a class record lost by an older version. */
interface Link { classId: string; cursor: string | null; checked?: boolean; }

const LINK_KEY = "spelljar/sync-link"; // outside the class's own keys, so removing a class does not lose it by accident
const PUSH_BATCH = 400;

function deviceLink(): LinkStore {
  return {
    get() { try { return localStorage.getItem(LINK_KEY); } catch { return null; } },
    set(v) { try { if (v === null) localStorage.removeItem(LINK_KEY); else localStorage.setItem(LINK_KEY, v); } catch { /* storage blocked: sync simply restarts next time */ } },
  };
}

class HttpError extends Error { constructor(public status: number) { super(`StoryJar answered ${status}`); } }

export class SpelljarSync {
  private state: SyncState = { kind: "checking" };
  private listeners = new Set<() => void>();
  private teacher = "";

  constructor(private store: SpelljarStore, private fetcher: Fetch = (i, init) => fetch(i, init), private links: LinkStore = deviceLink()) {}

  getState = (): SyncState => this.state;
  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => this.listeners.delete(fn); };
  private set(state: SyncState) { this.state = state; for (const fn of this.listeners) fn(); }

  private link(): Link | null {
    try { const l = JSON.parse(this.links.get() ?? "null") as Link | null; return l && typeof l.classId === "string" ? l : null; } catch { return null; }
  }
  private saveLink(l: Link | null) { this.links.set(l ? JSON.stringify(l) : null); }

  private async call(path: string, init: RequestInit = {}): Promise<unknown> {
    const res = await this.fetcher(`${STORYJAR_API}${path}`, {
      ...init, credentials: "same-origin",
      headers: { accept: "application/json", ...(init.body ? { "content-type": "application/json" } : {}) },
    });
    if (!res.ok) throw new HttpError(res.status);
    if (!(res.headers.get("content-type") ?? "").includes("json")) throw new HttpError(404); // an HTML page: this is not StoryJar
    return res.json();
  }

  /** Call once when the app opens, and again when the teacher comes back to the tab. */
  start(): Promise<void> { return (this.starting ??= this.begin().finally(() => { this.starting = null; })); }
  private starting: Promise<void> | null = null;

  private async begin(): Promise<void> {
    let me: { teacher?: { displayName?: string }; classes?: AccountClass[] };
    try { me = (await this.call("/me")) as typeof me; }
    catch (e) {
      this.store.setSyncAdapter(null);
      this.set({ kind: e instanceof HttpError && (e.status === 401 || e.status === 403) ? "signedOut" : "unavailable" });
      return;
    }
    this.teacher = me.teacher?.displayName ?? "";
    const classes = (me.classes ?? []).filter((c) => c && typeof c.id === "string").map((c) => ({ id: c.id, name: String(c.name ?? ""), ...(typeof c.updatedAt === "string" ? { updatedAt: c.updatedAt } : {}) }));
    const link = this.link();
    if (link && classes.some((c) => c.id === link.classId)) { await this.attach(link); return; }
    if (link) this.dropClass(); // the class was removed from the account on another device: it goes from this one too
    const choosing: SyncState = { kind: "choose", teacher: this.teacher, classes };
    if (!this.store.getState().klass) { this.set(choosing); return; }
    // Signed in means synced: a class that is only on this device goes to the account, as a class of its own.
    const problem = await this.keep();
    if (problem) this.set({ ...choosing, problem });
  }

  /** Take the class off this device. The account's copy, if there is one, is not touched. */
  private dropClass() {
    this.saveLink(null);
    this.store.setSyncAdapter(null);
    this.store.removeClass();
    this.store.clearDirty();
  }

  private adapter(classId: string): SyncAdapter {
    return {
      push: async (records) => {
        const acked: string[] = [];
        for (let i = 0; i < records.length; i += PUSH_BATCH) {
          const out = (await this.call(`/classes/${classId}/records`, { method: "PUT", body: JSON.stringify({ records: records.slice(i, i + PUSH_BATCH) }) })) as { accepted?: string[]; newer?: SyncRecord[] };
          acked.push(...(out.accepted ?? []));
          // The account holds a newer copy of these: take it, and stop trying to send ours.
          if (out.newer?.length) this.store.applyRemote(out.newer, { force: true });
        }
        return acked;
      },
      pull: async (since) => {
        const out = (await this.call(`/classes/${classId}/records${since ? `?since=${encodeURIComponent(since)}` : ""}`)) as { records?: SyncRecord[]; cursor?: string };
        return { records: out.records ?? [], cursor: String(out.cursor ?? since ?? "0") };
      },
    };
  }

  // Pull first, then let the store send what this device changed.
  private async attach(link: Link): Promise<void> {
    const adapter = this.adapter(link.classId);
    try {
      const { records, cursor } = await adapter.pull(link.checked ? link.cursor : null);
      this.store.applyRemote(records);
      // Until 11 December 2026, restoring a download on a linked device deleted the class record in the
      // account and left the rest, so no other device could open the class. The device still has it:
      // send everything again. (A deleted class record never empties a device, so nothing was lost here.)
      if (!link.checked && this.store.getState().klass && !records.some((r) => r.key === "class" && r.value)) this.store.markAllDirty();
      this.saveLink({ classId: link.classId, cursor, checked: true });
      this.store.setSyncAdapter(adapter);
      this.set({ kind: "linked", teacher: this.teacher, classId: link.classId });
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) { this.dropClass(); await this.begin(); return; }
      if (e instanceof HttpError && e.status === 401) { this.store.setSyncAdapter(null); this.set({ kind: "signedOut" }); return; }
      this.set({ kind: "linked", teacher: this.teacher, classId: link.classId, problem: "StoryJar can’t be reached just now. Marks are saved on this device and will sync when it can." });
    }
  }

  /** Fetch what other devices changed. Safe to call often. */
  async refresh(): Promise<void> {
    const link = this.link();
    if (this.state.kind === "linked" && link) await this.attach(link); else if (this.state.kind !== "checking") await this.start();
  }

  /** Keep the class that is on this device in the account. First run calls this the moment a class is added. */
  async keepThisClass(): Promise<void> {
    if (this.state.kind !== "choose") return;
    const choosing = this.state;
    const problem = await this.keep();
    if (problem) this.set({ ...choosing, problem });
  }

  // One send at a time: coming back to the tab while a class is on its way must not make a second one.
  private keeping: Promise<string | null> | null = null;
  private keep(): Promise<string | null> { return (this.keeping ??= this.sendClass().finally(() => { this.keeping = null; })); }
  /** Null when the class is in the account (or there is none to send); otherwise what to tell the teacher. */
  private async sendClass(): Promise<string | null> {
    const klass = this.store.getState().klass;
    if (!klass || this.link()) return null;
    try {
      const made = (await this.call("/classes", { method: "POST", body: JSON.stringify({ name: klass.name.slice(0, 60) }) })) as { id: string };
      this.saveLink({ classId: made.id, cursor: null, checked: true });
      this.store.markAllDirty();
      this.store.setSyncAdapter(this.adapter(made.id));
      this.set({ kind: "linked", teacher: this.teacher, classId: made.id });
      return null;
    } catch (e) {
      return e instanceof HttpError && e.status === 403
        ? "This StoryJar account can’t save new work at the moment. Your marks stay on this device."
        : "That didn’t work. Your marks are still on this device; try again in a moment.";
    }
  }

  /** The teacher's choice: use a class already kept in the account. Replaces what is on this device. */
  async openAccountClass(classId: string): Promise<void> {
    if (this.state.kind !== "choose") return;
    const choosing = this.state;
    try {
      const adapter = this.adapter(classId);
      const { records, cursor } = await adapter.pull(null);
      if (!records.some((r) => r.key === "class" && r.value)) throw new HttpError(404);
      this.store.setSyncAdapter(null);
      this.store.removeClass();
      this.store.clearDirty();
      this.store.applyRemote(records, { force: true });
      this.saveLink({ classId, cursor, checked: true });
      this.store.setSyncAdapter(adapter);
      this.set({ kind: "linked", teacher: this.teacher, classId });
    } catch {
      this.set({ ...choosing, problem: "That class couldn’t be opened. Nothing on this device was changed." });
    }
  }

  /** How many pupils and tests a class in the account has, and whether it can be opened. Null if it could not be read. */
  async describeAccountClass(classId: string): Promise<AccountClassSummary | null> {
    try {
      const { records } = await this.adapter(classId).pull(null);
      const live = (kind: string) => records.filter((r) => r.key.startsWith(kind) && r.value).length;
      return { pupils: live("child:"), tests: live("test:"), canOpen: records.some((r) => r.key === "class" && r.value) };
    } catch { return null; }
  }

  /** The teacher's choice: delete a class from the account without opening it. Nothing on this device changes. */
  async deleteAccountClass(classId: string): Promise<boolean> {
    if (this.state.kind !== "choose") return false;
    const choosing = this.state;
    try { await this.call(`/classes/${classId}`, { method: "DELETE" }); }
    catch (e) {
      if (!(e instanceof HttpError && e.status === 404)) { this.set({ ...choosing, problem: "That class couldn’t be removed just now. Try again in a moment." }); return false; }
    }
    await this.start();
    return true;
  }

  /**
   * Sign out of StoryJar on this browser (Spelljar has no accounts of its own, so this is the whole
   * StoryJar session). The class comes off this device, only after StoryJar has confirmed the
   * sign-out; the copy in the account is untouched and opens again at the next sign-in. Marks still
   * waiting are sent first; any that cannot be sent are lost, which the teacher is told before this.
   */
  async signOut(): Promise<boolean> {
    const was = this.state;
    await this.store.flush();
    try { await this.call("/sign-out", { method: "POST", body: "{}" }); }
    catch (e) {
      if (!(e instanceof HttpError && e.status === 401)) { // 401: already signed out, which is what was asked for
        if (was.kind === "linked" || was.kind === "choose") this.set({ ...was, problem: "You couldn’t be signed out just now. Check your connection and try again." });
        return false;
      }
    }
    this.dropClass();
    this.teacher = "";
    this.set({ kind: "signedOut" });
    return true;
  }

  /** Remove the class: from the account first, then from this device. Nothing goes if the account cannot be reached. */
  async removeClass(): Promise<boolean> {
    const link = this.link();
    if (link) {
      try { await this.call(`/classes/${link.classId}`, { method: "DELETE" }); }
      catch (e) { if (!(e instanceof HttpError && e.status === 404)) { if (this.state.kind === "linked") this.set({ ...this.state, problem: "The class couldn’t be removed from StoryJar just now. Try again when you are online." }); return false; } }
    }
    this.dropClass();
    if (this.state.kind === "linked" || this.state.kind === "choose") await this.start();
    return true;
  }
}

let shared: SpelljarSync | null = null;
/** The app's one sync controller. Starts on first use and refreshes when the tab is shown again. */
export function appSync(store: SpelljarStore): SpelljarSync {
  if (shared) return shared;
  const made = new SpelljarSync(store);
  shared = made;
  void made.start();
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") void made.refresh(); });
  return made;
}

export function useSyncState(sync: SpelljarSync): SyncState { return useSyncExternalStore(sync.subscribe, sync.getState, sync.getState); }
