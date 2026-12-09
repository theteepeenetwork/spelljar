// StoryJar: the account teachers sign in with (SPEC §10.2). Spelljar is served
// from storyjar.co.uk/spelljar, so StoryJar's own routes are same-origin and
// the browser sends the teacher's session cookie itself: no tokens here.
//
// This file reads the teacher's StoryJar classes (to bring a class list
// across); src/data/sync.ts keeps a Spelljar class in the account. The routes
// are StoryJar's /api/spelljar/v1 (its docs/spelljar.md). Anywhere they are
// missing (local development), every call ends in "unavailable" and the
// screens say so.
import { firstNames } from "./hubImport";

export const STORYJAR_API = "/api/spelljar/v1";
export const STORYJAR_SIGN_IN = "/login/teacher?next=/spelljar/";
// Spelljar has no accounts of its own: registering and resetting a password
// happen on StoryJar's pages, so no password is ever typed into Spelljar.
export const STORYJAR_REGISTER = "/signup/teacher";
export const STORYJAR_FORGOTTEN = "/login/teacher/forgotten";

export interface StoryJarClass { id: string; name: string; yearGroup: string; pupils: string[]; }

export type StoryJarResult<T> =
  | { ok: true; value: T }
  | { ok: false; reason: "signedOut" | "unavailable" | "offline"; message: string };

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const MESSAGES = {
  signedOut: "Sign in to StoryJar first, then come back here.",
  unavailable: "StoryJar classes can’t be reached from Spelljar yet.",
  offline: "You seem to be offline. Try again when you are connected.",
};
function fail<T>(reason: "signedOut" | "unavailable" | "offline"): StoryJarResult<T> { return { ok: false, reason, message: MESSAGES[reason] }; }

/**
 * The signed-in teacher's StoryJar classes with their pupils, cut down to first
 * names (an initial is kept where two pupils in a class share a first name).
 * StoryJar holds one `name` per pupil, which may include a surname: it is
 * dropped here, before anything is stored or shown.
 */
export async function fetchStoryJarClasses(fetcher: Fetch = (i, init) => fetch(i, init)): Promise<StoryJarResult<StoryJarClass[]>> {
  let res: Response;
  try { res = await fetcher(`${STORYJAR_API}/storyjar-classes`, { credentials: "same-origin", headers: { accept: "application/json" } }); }
  catch { return fail("offline"); }
  if (res.status === 401 || res.status === 403) return fail("signedOut");
  if (!res.ok || !(res.headers.get("content-type") ?? "").includes("json")) return fail("unavailable");
  let body: unknown;
  try { body = await res.json(); } catch { return fail("unavailable"); }
  const list = (body as { classes?: unknown })?.classes;
  if (!Array.isArray(list)) return fail("unavailable");
  const classes: StoryJarClass[] = [];
  for (const c of list as { id?: unknown; name?: unknown; yearGroup?: unknown; students?: unknown }[]) {
    if (!c || typeof c.id !== "string" || typeof c.name !== "string") continue;
    const names = (Array.isArray(c.students) ? c.students : []).map((s: { name?: unknown }) => (typeof s?.name === "string" ? s.name.trim() : "")).filter((n: string) => n !== "");
    classes.push({ id: c.id, name: c.name.trim(), yearGroup: typeof c.yearGroup === "string" ? c.yearGroup.trim() : "", pupils: firstNames(names) });
  }
  return { ok: true, value: classes };
}

/** Names from a StoryJar class that are not already in the Spelljar class (compared without case). */
export function newPupils(storyJarNames: string[], existing: string[]): string[] {
  const have = new Set(existing.map((n) => n.toLowerCase()));
  return storyJarNames.filter((n) => !have.has(n.toLowerCase()));
}
