// Shared by the end-to-end tests: a stand-in for StoryJar's /api/spelljar/v1
// (the real routes live in the StoryJar repository and have their own tests),
// and a way to put the illustrative class on the device without any button
// for it in the app (the storage is built once by global-setup.ts).
import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { SEED_FILE } from "./seed-file";

export type Rec = { key: string; value: unknown; updatedAt: string };
export interface FakeAccount { classes: Map<string, { name: string; records: Map<string, Rec> }>; puts: number; signedOut: boolean; registered: { name: string; email: string; password: string; from: string }[]; }
export interface FakeStoryJarClass { id: string; name: string; yearGroup: string; pupils: string[]; }

export async function fakeStoryJar(page: Page, opts: { signedIn: boolean; storyJarClasses?: FakeStoryJarClass[] }): Promise<FakeAccount> {
  const account: FakeAccount = { classes: new Map(), puts: 0, signedOut: false, registered: [] };
  await page.route("**/api/spelljar/v1/**", async (route) => {
    const req = route.request(); const path = new URL(req.url()).pathname.replace("/api/spelljar/v1", "");
    const json = (status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (path === "/sign-out" && req.method() === "POST") { account.signedOut = true; return json(200, { ok: true }); }
    if (path === "/register" && req.method() === "POST") {
      // Like StoryJar: the account is made, and nobody is signed in until the emailed link is opened.
      const body = req.postDataJSON();
      if (body.email === "taken@school.example") return json(409, { error: { type: "exists", message: "An account with that email already exists. Try signing in.", field: "email" } });
      account.registered.push(body);
      return json(201, { email: body.email });
    }
    if (!opts.signedIn || account.signedOut) return json(401, { error: { type: "unauthorized", message: "Sign in." } });
    if (path === "/me") return json(200, { teacher: { displayName: "Mr Pearson" }, classes: [...account.classes].map(([id, c]) => ({ id, name: c.name })) });
    if (path === "/storyjar-classes") return json(200, { classes: (opts.storyJarClasses ?? []).map((c) => ({ id: c.id, name: c.name, yearGroup: c.yearGroup, students: c.pupils.map((name) => ({ name })) })) });
    if (path === "/classes" && req.method() === "POST") { account.classes.set("sj1", { name: req.postDataJSON().name, records: new Map() }); return json(201, { id: "sj1" }); }
    const klass = account.classes.get(path.split("/")[2]);
    if (!klass) return json(404, { error: {} });
    if (req.method() === "DELETE") { account.classes.delete(path.split("/")[2]); return json(200, { ok: true }); }
    if (req.method() === "PUT") {
      account.puts += 1;
      const records = req.postDataJSON().records as Rec[];
      for (const r of records) klass.records.set(r.key, r);
      return json(200, { accepted: records.map((r) => r.key), newer: [], cursor: String(klass.records.size) });
    }
    return json(200, { records: [...klass.records.values()], cursor: String(klass.records.size) });
  });
  return account;
}

/** Puts the sample class on this device and reloads. Call after the page has opened once. */
export async function seedSampleClass(page: Page) {
  const entries = JSON.parse(readFileSync(SEED_FILE, "utf8")) as Record<string, string>; // written by global-setup.ts
  await page.evaluate((all) => { localStorage.clear(); for (const [k, v] of Object.entries(all)) localStorage.setItem(k, v); }, entries);
  await page.reload();
}
