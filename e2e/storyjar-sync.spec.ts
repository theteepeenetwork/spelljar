// Sign-in and sync with StoryJar, against a stand-in for /api/spelljar/v1
// (the real routes live in the StoryJar repository and have their own tests).
import { expect, test, type Page } from "@playwright/test";
import { fakeStoryJar, seedSampleClass, type Rec } from "./helpers";

async function open(page: Page, path = "./") {
  await page.clock.setFixedTime(new Date("2026-12-09T10:00:00"));
  await page.goto("./");
  await page.evaluate(() => localStorage.clear());
  await page.goto(path);
}

test("signed out: Register is a form, Sign in is one button to StoryJar and back", async ({ page }) => {
  await fakeStoryJar(page, { signedIn: false });
  await open(page);
  await expect(page.getByText("Step 1 of 2 · Your account")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Register" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByLabel("Your name")).toBeVisible();
  await expect(page.getByLabel("School email")).toBeVisible();
  await expect(page.getByLabel("Password")).toHaveAttribute("type", "password");
  await expect(page.locator('a[href*="signup"]')).toHaveCount(0); // registering never leaves Spelljar
  await expect(page.locator('a[href^="/login/teacher?"]')).toHaveCount(0); // and Register has no second way in
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/register-${page.viewportSize()!.width}.png`, fullPage: true });

  await page.getByRole("tab", { name: "Register" }).press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Sign in" })).toBeFocused();
  await expect(page.locator("input")).toHaveCount(0); // no password is typed into Spelljar to sign in
  await expect(page.locator('a[href^="/login/teacher?"]')).toHaveCount(1); // one way in, not two buttons to the same page
  await expect(page.getByRole("link", { name: "Sign in with StoryJar" })).toHaveAttribute("href", "/login/teacher?next=/spelljar/");
  await expect(page.getByRole("link", { name: "Forgotten your password?" })).toHaveAttribute("href", "/login/teacher/forgotten");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/signin-${page.viewportSize()!.width}.png`, fullPage: true });
});

test("registering: checked here, made by StoryJar, and the teacher stays in Spelljar", async ({ page }) => {
  const account = await fakeStoryJar(page, { signedIn: false });
  await open(page);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Add your name.")).toBeVisible();
  await expect(page.getByLabel("Your name")).toBeFocused();
  expect(account.registered).toHaveLength(0);

  await page.getByLabel("Your name").fill("Miss Ada Reed");
  await page.getByLabel("School email").fill("taken@school.example");
  await page.getByLabel("Password").fill("long enough");
  await page.getByLabel("Password").press("Enter");
  await expect(page.getByText("An account with that email already exists. Try signing in.")).toBeVisible();
  await expect(page.getByLabel("School email")).toBeFocused();

  await page.getByLabel("School email").fill("Ada@School.example");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeFocused();
  await expect(page.getByText("ada@school.example")).toBeVisible();
  await expect(page.getByText(/come straight back to Spelljar/)).toBeVisible();
  await expect(page.getByRole("link", { name: "No email, or the wrong address?" })).toHaveAttribute("href", "/check-email");
  expect(new URL(page.url()).pathname).toMatch(/\/spelljar\/$|^\/$/);
  expect(account.registered).toEqual([{ name: "Miss Ada Reed", email: "ada@school.example", password: "long enough", from: "spelljar" }]);
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain("long enough"); // nothing typed is kept on the device
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/check-email-${page.viewportSize()!.width}.png`, fullPage: true });
});

test("signed out with a class still on the device: the sign-in screen, the class out of sight, nothing sent", async ({ page }) => {
  const account = await fakeStoryJar(page, { signedIn: false });
  await open(page);
  await seedSampleClass(page);
  await page.goto("./settings");
  await expect(page.getByRole("link", { name: "Sign in with StoryJar" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Sign in" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText(/You have been signed out\. Sign in to open .+ again/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Settings" })).toHaveCount(0);
  await expect(page.getByRole("navigation")).toHaveCount(0);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/signedout-gate-${page.viewportSize()!.width}.png`, fullPage: true });
  expect(account.puts).toBe(0);
});

test("signing in with a class on the device keeps it in the account without a question", async ({ page }) => {
  const account = await fakeStoryJar(page, { signedIn: true });
  await open(page);
  await seedSampleClass(page);
  await page.goto("./settings");
  await expect(page.getByRole("heading", { name: "Your StoryJar account" })).toBeVisible();
  await expect(page.getByText("Signed in as Mr Pearson.")).toBeVisible();
  await expect(page.getByText(/every mark are in your StoryJar account/)).toBeVisible();
  await expect(page.getByText("Saved on this device.")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Stop keeping|Keep .* in my StoryJar/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Choose a Hub backup…" })).toBeVisible(); // the Hub import lives here, under Your data
  expect(account.classes.size).toBe(1);
  expect(account.classes.get("sj1")!.records.get("class")!.value).toBeTruthy();
});

test("step 2: StoryJar classes come first; the chosen one is added and kept in the account", async ({ page }) => {
  const account = await fakeStoryJar(page, { signedIn: true, storyJarClasses: [
    { id: "a", name: "Year 3 Rowan", yearGroup: "Year 3", pupils: ["Maya", "Noah", "Oliver"] },
    { id: "b", name: "Year 3 Willow", yearGroup: "Year 3", pupils: ["Isla", "Harry"] },
  ] });
  await open(page);
  await expect(page.getByText("Signed in with StoryJar")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your StoryJar classes" })).toBeVisible();
  await expect(page.getByRole("radio", { name: /Year 3 Rowan\s*3 pupils/ })).toBeChecked();
  await expect(page.getByRole("button", { name: "Type or paste names" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Import a spreadsheet" })).toBeVisible();

  await page.getByRole("radio", { name: /Year 3 Willow/ }).check();
  await page.getByRole("button", { name: "Add Year 3 Willow" }).click();
  await expect(page.getByRole("heading", { name: "Year 3 Willow is in" })).toBeVisible();
  await expect(page.getByText("2 pupils added.")).toBeVisible();
  await expect.poll(() => [...(account.classes.get("sj1")?.records.keys() ?? [])].filter((k) => k.startsWith("child:")).length).toBe(2);
  expect(JSON.stringify([...account.classes.get("sj1")!.records.values()])).not.toMatch(/surname|photo/i);
  await page.getByRole("link", { name: "Start with 1:1 checks" }).click();
  await expect(page.getByRole("link", { name: /Isla/ })).toBeVisible();
});

test("signed in: a typed class is kept in the account, marks follow each tap, removing it removes both", async ({ page }) => {
  const account = await fakeStoryJar(page, { signedIn: true });
  await open(page);
  await page.getByRole("textbox", { name: "Class name" }).fill("Year 3 Rowan");
  await page.getByRole("textbox", { name: /first names/i }).fill("Maya\nNoah\nOliver");
  await page.getByRole("button", { name: "Add 3 pupils" }).click();
  await page.getByRole("link", { name: "Plan your first test" }).click();
  await page.getByRole("button", { name: "Create 1 test" }).click();

  await page.goto("./settings");
  await expect(page.getByText("Signed in as Mr Pearson.")).toBeVisible();
  const kept = account.classes.get("sj1")!;
  await expect.poll(() => [...kept.records.keys()].filter((k) => k.startsWith("child:")).length).toBe(3);
  expect(JSON.stringify([...kept.records.values()])).not.toMatch(/surname|photo/i);

  // A mark reaches the account without any save button.
  await page.goto("./");
  await page.getByRole("link", { name: "Mark Whole class" }).click();
  await page.getByRole("button", { name: /^1, / }).click();
  await expect.poll(() => [...kept.records.keys()].some((k) => k.startsWith("sheet:"))).toBe(true);
  const sheet = [...kept.records.values()].find((r) => r.key.startsWith("sheet:"))!;
  expect((sheet.value as { words: Record<string, string> }).words).toEqual({ the: "right" });

  // Removing the class removes it from the account as well, and first run is step 2 again.
  await page.goto("./settings");
  await page.getByRole("button", { name: "Remove class…" }).click();
  await expect(page.getByText(/from this device and from your StoryJar account/)).toBeVisible();
  await page.getByRole("button", { name: "Yes, remove this class" }).click();
  await expect(page.getByRole("heading", { name: "Add your class" })).toBeVisible();
  expect(account.classes.size).toBe(0);
});

test("a returning teacher goes straight to the class kept in their account", async ({ page }) => {
  const account = await fakeStoryJar(page, { signedIn: true });
  account.classes.set("sj1", { name: "Year 3 Rowan", records: new Map<string, Rec>([
    ["class", { key: "class", updatedAt: "2026-12-08T09:00:00.000Z", value: { id: "class_1", name: "Year 3 Rowan", yearGroup: "Year 3", testDay: 4, wordsPerTest: 20, secureAfter: 2, moveUp: { kind: "allTen" }, theme: "light", reduceMotion: false, createdAt: "2026-12-08T09:00:00.000Z" } }],
    ["child:c1", { key: "child:c1", updatedAt: "2026-12-08T09:00:00.000Z", value: { id: "c1", firstName: "Maya", classId: "class_1", createdAt: "2026-12-08T09:00:00.000Z" } }],
    ["child:c2", { key: "child:c2", updatedAt: "2026-12-08T09:00:00.000Z", value: { id: "c2", firstName: "Noah", classId: "class_1", createdAt: "2026-12-08T09:00:00.000Z" } }],
  ]) });
  await open(page);
  // A returning teacher with one class goes straight in: no step 2, no button to press.
  await expect(page.getByText("Year 3 Rowan · 2 pupils").first()).toBeVisible();
  expect(account.puts).toBe(0); // opening a class sends nothing back
  await page.goto("./?mode=check");
  await expect(page.getByRole("link", { name: /Maya/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Noah/ })).toBeVisible();
});

test("two classes of the same name are told apart, and one that cannot be opened can be removed", async ({ page }) => {
  const account = await fakeStoryJar(page, { signedIn: true });
  const at = "2026-12-08T09:00:00.000Z";
  const child = (id: string, firstName: string): [string, Rec] => [`child:${id}`, { key: `child:${id}`, updatedAt: at, value: { id, firstName, classId: "class_1", createdAt: at } }];
  // The first lost its class record (an older version did this when a class was restored): pupils, but nothing to open.
  account.classes.set("old", { name: "Class 6 2026-2027", records: new Map<string, Rec>([["class", { key: "class", updatedAt: at, value: null }], child("a1", "Ava")]) });
  account.classes.set("new", { name: "Class 6 2026-2027", records: new Map<string, Rec>([
    ["class", { key: "class", updatedAt: at, value: { id: "class_1", name: "Class 6 2026-2027", yearGroup: "Year 6", testDay: 4, wordsPerTest: 20, secureAfter: 2, moveUp: { kind: "allTen" }, theme: "light", reduceMotion: false, createdAt: at } }],
    child("c1", "Maya"), child("c2", "Noah"),
  ]) });
  await open(page);
  await expect(page.getByRole("heading", { name: "Your Spelljar classes" })).toBeVisible();
  const rows = page.locator(".sji-keptrow");
  await expect(rows.nth(0)).toContainText("Can’t be opened");
  await expect(rows.nth(0)).toContainText("1 pupil");
  await expect(rows.nth(1)).toContainText("2 pupils");
  await expect(rows.nth(0).getByRole("button", { name: /^Open/ })).toBeDisabled();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/kept-${page.viewportSize()!.width}.png`, fullPage: true });

  await rows.nth(0).getByRole("button", { name: /^Remove/ }).click();
  await expect(rows.nth(0)).toContainText("can’t be undone");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/kept-confirm-${page.viewportSize()!.width}.png`, fullPage: true });
  await rows.nth(0).getByRole("button", { name: "Keep it" }).click();
  expect(account.classes.has("old")).toBe(true);
  await rows.nth(0).getByRole("button", { name: /^Remove/ }).click();
  await rows.nth(0).getByRole("button", { name: "Yes, delete it from StoryJar" }).click();
  // One class left, so it opens by itself.
  await expect(page.getByText("Class 6 2026-2027 · 2 pupils").first()).toBeVisible();
  expect(account.classes.has("old")).toBe(false);
  expect(account.classes.has("new")).toBe(true);
});

test("signing out: one press takes the class off the device and leaves it in the account", async ({ page }) => {
  const account = await fakeStoryJar(page, { signedIn: true });
  const at = "2026-12-08T09:00:00.000Z";
  account.classes.set("sj1", { name: "Year 3 Rowan", records: new Map<string, Rec>([
    ["class", { key: "class", updatedAt: at, value: { id: "class_1", name: "Year 3 Rowan", yearGroup: "Year 3", testDay: 4, wordsPerTest: 20, secureAfter: 2, moveUp: { kind: "allTen" }, theme: "light", reduceMotion: false, createdAt: at } }],
    ["child:c1", { key: "child:c1", updatedAt: at, value: { id: "c1", firstName: "Maya", classId: "class_1", createdAt: at } }],
  ]) });
  await open(page);
  await expect(page.getByText("Year 3 Rowan · 1 pupil").first()).toBeVisible();
  // A browser from before the flag existed, its class already on the device: opening the class records the sign-in.
  await page.evaluate(() => localStorage.removeItem("spelljar:signed-in-here"));
  await page.goto("./settings");
  await expect(page.getByText("Signing out takes Year 3 Rowan off this device. It stays in your StoryJar account and opens again when you sign in.")).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/signout-settings-${page.viewportSize()!.width}.png`, fullPage: true });
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  // Signed out, with no class left on this browser: back at the front door.
  await expect(page.getByRole("link", { name: "Sign in with StoryJar" })).toBeVisible();
  await expect(page.getByText(/You have been signed out/)).toHaveCount(0);
  expect(account.signedOut).toBe(true);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /class|children/.test(k) && localStorage.getItem(k) && localStorage.getItem(k) !== "[]"))).toEqual([]);
  expect(account.classes.get("sj1")!.records.get("class")!.value).toBeTruthy(); // the account's copy is untouched

  // Signed in again with two classes: the welcome screen has its own Sign out.
  account.signedOut = false;
  account.classes.set("sj2", { name: "Year 4 Oak", records: new Map(account.classes.get("sj1")!.records) });
  await page.goto("./");
  await expect(page.getByRole("heading", { name: "Your Spelljar classes" })).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/signout-welcome.png`, fullPage: true });
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("link", { name: "Sign in with StoryJar" })).toBeVisible();
  expect(account.signedOut).toBe(true);
});
