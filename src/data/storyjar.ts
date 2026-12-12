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
// Spelljar has no accounts of its own: a teacher who registers here is given a
// StoryJar account by StoryJar (`registerTeacher` below), and signing in and
// resetting a password happen on StoryJar's pages.
export const STORYJAR_FORGOTTEN = "/login/teacher/forgotten";
// StoryJar's "Check your email": send the link again, or correct the address.
export const STORYJAR_CHECK_EMAIL = "/check-email";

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

// ---- registering ----------------------------------------------------------------

export const MIN_PASSWORD = 8;
export interface Registration { name: string; email: string; password: string; }
export type RegistrationField = keyof Registration;
export type RegistrationResult =
  | { ok: true; email: string }
  | { ok: false; reason: "refused" | "unavailable" | "offline"; message: string; field?: RegistrationField };

/** What is wrong with the form, in the order the fields appear. Empty when it can be sent. */
export function checkRegistration(r: Registration): Partial<Record<RegistrationField, string>> {
  const out: Partial<Record<RegistrationField, string>> = {};
  if (!r.name.trim()) out.name = "Add your name.";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email.trim())) out.email = "That email doesn’t look right. Check it for typing mistakes.";
  if (r.password.length < MIN_PASSWORD) out.password = `Your password needs at least ${MIN_PASSWORD} characters.`;
  return out;
}

/**
 * Registers a teacher from Spelljar's own form: `POST /register` makes their
 * StoryJar account, which is their Spelljar one, and emails a link to confirm
 * the address. That link ends at /spelljar/, not on StoryJar. The request goes
 * straight to StoryJar's route on this origin; Spelljar's own server never
 * sees it, and nothing typed here is kept on the device.
 *
 * StoryJar answers 201 `{ email }`, or `{ error: { type, message, field? } }`
 * with a sentence to show (address already used, too many tries, a field it
 * will not take).
 */
export async function registerTeacher(input: Registration, fetcher: Fetch = (i, init) => fetch(i, init)): Promise<RegistrationResult> {
  const unavailable: RegistrationResult = { ok: false, reason: "unavailable", message: "Spelljar can’t create your account just now. Nothing has been saved. Try again in a few minutes." };
  let res: Response;
  try {
    res = await fetcher(`${STORYJAR_API}/register`, {
      method: "POST", credentials: "same-origin", headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({ name: input.name.trim(), email: input.email.trim().toLowerCase(), password: input.password, from: "spelljar" }),
    });
  } catch { return { ok: false, reason: "offline", message: MESSAGES.offline }; }
  if (!(res.headers.get("content-type") ?? "").includes("json")) return unavailable;
  let body: unknown;
  try { body = await res.json(); } catch { return unavailable; }
  if (res.ok) {
    const email = (body as { email?: unknown })?.email;
    return { ok: true, email: typeof email === "string" && email ? email : input.email.trim().toLowerCase() };
  }
  // 404: the route is not there (local development, or a StoryJar without it).
  const error = (body as { error?: { message?: unknown; field?: unknown } })?.error;
  if (res.status === 404 || res.status >= 500 || typeof error?.message !== "string" || !error.message) return unavailable;
  const field = error.field === "name" || error.field === "email" || error.field === "password" ? error.field : undefined;
  return { ok: false, reason: "refused", message: error.message, field };
}
