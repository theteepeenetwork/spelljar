// Sign-in and sync with StoryJar, against a stand-in for /api/spelljar/v1
// (the real routes live in the StoryJar repository and have their own tests).
import { expect, test, type Page } from "@playwright/test";

type Rec = { key: string; value: unknown; updatedAt: string };

async function fakeStoryJar(page: Page, opts: { signedIn: boolean }) {
  const account = { classes: new Map<string, { name: string; records: Map<string, Rec> }>(), puts: 0 };
  await page.route("**/api/spelljar/v1/**", async (route) => {
    const req = route.request(); const path = new URL(req.url()).pathname.replace("/api/spelljar/v1", "");
    const json = (status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (!opts.signedIn) return json(401, { error: { type: "unauthorized", message: "Sign in." } });
    if (path === "/me") return json(200, { teacher: { displayName: "Mr Pearson" }, classes: [...account.classes].map(([id, c]) => ({ id, name: c.name })) });
    if (path === "/storyjar-classes") return json(200, { classes: [] });
    if (path === "/classes" && req.method() === "POST") { account.classes.set("sj1", { name: req.postDataJSON().name, records: new Map() }); return json(201, { id: "sj1" }); }
    const klass = account.classes.get(path.split("/")[2]);
    if (!klass) return json(404, { error: {} });
    if (req.method() === "DELETE") { account.classes.clear(); return json(200, { ok: true }); }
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

async function open(page: Page, path = "./") {
  await page.clock.setFixedTime(new Date("2026-12-09T10:00:00"));
  await page.goto("./");
  await page.evaluate(() => localStorage.clear());
  await page.goto(path);
}

test("signed out: the app works on the device and offers StoryJar sign-in", async ({ page }) => {
  await fakeStoryJar(page, { signedIn: false });
  await open(page);
  await expect(page.getByRole("link", { name: "Sign in with StoryJar" })).toHaveAttribute("href", "/login/teacher?next=/spelljar/");
  await page.getByRole("button", { name: "Try it with a sample class" }).click();
  await page.goto("./settings");
  await expect(page.getByText("Saved on this device.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in with StoryJar" })).toBeVisible();
});

test("signed in: nothing is sent until the teacher chooses, then marks follow each tap", async ({ page }) => {
  const account = await fakeStoryJar(page, { signedIn: true });
  await open(page);
  await page.getByRole("textbox", { name: "Class name" }).fill("Year 3 Rowan");
  await page.getByRole("textbox", { name: /first names/i }).fill("Maya\nNoah\nOliver");
  await page.getByRole("button", { name: "Add 3 children" }).click();
  await page.getByRole("link", { name: "Plan your first test" }).click();
  await page.getByRole("button", { name: "Create 1 test" }).click();

  await page.goto("./settings");
  await expect(page.getByText(/You are signed in to StoryJar as Mr Pearson/)).toBeVisible();
  expect(account.classes.size).toBe(0);
  expect(account.puts).toBe(0);

  await page.getByRole("button", { name: "Keep Year 3 Rowan in my StoryJar account" }).click();
  await expect(page.getByText(/kept in your StoryJar account \(Mr Pearson\)/)).toBeVisible();
  const kept = account.classes.get("sj1")!;
  expect([...kept.records.keys()].filter((k) => k.startsWith("child:"))).toHaveLength(3);
  expect(JSON.stringify([...kept.records.values()])).not.toMatch(/surname|photo/i);

  // A mark reaches the account without any save button.
  await page.goto("./");
  await page.getByRole("link", { name: "Mark Whole class" }).click();
  await page.getByRole("button", { name: /^1, / }).click();
  await expect.poll(() => [...kept.records.keys()].some((k) => k.startsWith("sheet:"))).toBe(true);
  const sheet = [...kept.records.values()].find((r) => r.key.startsWith("sheet:"))!;
  expect((sheet.value as { words: Record<string, string> }).words).toEqual({ the: "right" });

  // Removing the class removes it from the account as well.
  await page.goto("./settings");
  await page.getByRole("button", { name: "Remove class…" }).click();
  await expect(page.getByText(/from this device and from your StoryJar account/)).toBeVisible();
  await page.getByRole("button", { name: "Yes, remove this class" }).click();
  await expect(page.getByRole("heading", { name: "Add your class to begin" })).toBeVisible();
  expect(account.classes.size).toBe(0);
});

test("a second device opens the class that is kept in the account", async ({ page }) => {
  const account = await fakeStoryJar(page, { signedIn: true });
  account.classes.set("sj1", { name: "Year 3 Rowan", records: new Map<string, Rec>([
    ["class", { key: "class", updatedAt: "2026-12-08T09:00:00.000Z", value: { id: "class_1", name: "Year 3 Rowan", yearGroup: "Year 3", testDay: 4, wordsPerTest: 20, secureAfter: 2, moveUp: { kind: "allTen" }, theme: "light", reduceMotion: false, createdAt: "2026-12-08T09:00:00.000Z" } }],
    ["child:c1", { key: "child:c1", updatedAt: "2026-12-08T09:00:00.000Z", value: { id: "c1", firstName: "Maya", classId: "class_1", createdAt: "2026-12-08T09:00:00.000Z" } }],
    ["child:c2", { key: "child:c2", updatedAt: "2026-12-08T09:00:00.000Z", value: { id: "c2", firstName: "Noah", classId: "class_1", createdAt: "2026-12-08T09:00:00.000Z" } }],
  ]) });
  await open(page);
  await page.getByRole("button", { name: "Open Year 3 Rowan" }).click();
  await expect(page.getByText("Year 3 Rowan · 2 pupils").first()).toBeVisible();
  expect(account.puts).toBe(0); // opening a class sends nothing back
  await page.goto("./?mode=check");
  await expect(page.getByRole("link", { name: /Maya/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Noah/ })).toBeVisible();
});
