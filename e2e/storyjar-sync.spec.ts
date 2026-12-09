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

test("signed out: step 1 offers StoryJar, hands email off to StoryJar, and takes no password", async ({ page }) => {
  await fakeStoryJar(page, { signedIn: false });
  await open(page);
  await expect(page.getByText("Step 1 of 2 · Your account")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Register" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("link", { name: "Continue with StoryJar" })).toHaveAttribute("href", "/login/teacher?next=/spelljar/");
  await expect(page.getByRole("link", { name: "Create account" })).toHaveAttribute("href", "/signup/teacher");
  await expect(page.locator("input")).toHaveCount(0); // no name, email or password is typed into Spelljar
  await expect(page.getByRole("textbox")).toHaveCount(0); // and no class can be added before signing in

  await page.getByRole("tab", { name: "Register" }).press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Sign in" })).toBeFocused();
  await expect(page.getByRole("link", { name: "Sign in", exact: true })).toHaveAttribute("href", "/login/teacher?next=/spelljar/");
  await expect(page.getByRole("link", { name: "Forgotten your password?" })).toHaveAttribute("href", "/login/teacher/forgotten");
});

test("a class already on the device opens without signing in, and nothing is sent", async ({ page }) => {
  const account = await fakeStoryJar(page, { signedIn: false });
  await open(page);
  await seedSampleClass(page);
  await page.goto("./settings");
  await expect(page.getByText("Saved on this device.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in with StoryJar" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Choose a Hub backup…" })).toBeVisible(); // the Hub import lives here, under Your data
  expect(account.puts).toBe(0);
});

test("step 2: StoryJar classes come first; the chosen one is added and kept in the account", async ({ page }) => {
  const account = await fakeStoryJar(page, { signedIn: true, storyJarClasses: [
    { id: "a", name: "Year 3 Rowan", yearGroup: "Year 3", pupils: ["Maya", "Noah", "Oliver"] },
    { id: "b", name: "Year 3 Willow", yearGroup: "Year 3", pupils: ["Isla", "Harry"] },
  ] });
  await open(page);
  await expect(page.getByText("Signed in with StoryJar")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your StoryJar classes" })).toBeVisible();
  await expect(page.getByRole("radio", { name: /Year 3 Rowan\s*3 children/ })).toBeChecked();
  await expect(page.getByRole("button", { name: "Type or paste names" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Import a spreadsheet" })).toBeVisible();

  await page.getByRole("radio", { name: /Year 3 Willow/ }).check();
  await page.getByRole("button", { name: "Add Year 3 Willow" }).click();
  await expect(page.getByRole("heading", { name: "Year 3 Willow is in" })).toBeVisible();
  await expect(page.getByText("2 children added.")).toBeVisible();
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
  await page.getByRole("button", { name: "Add 3 children" }).click();
  await page.getByRole("link", { name: "Plan your first test" }).click();
  await page.getByRole("button", { name: "Create 1 test" }).click();

  await page.goto("./settings");
  await expect(page.getByText(/kept in your StoryJar account \(Mr Pearson\)/)).toBeVisible();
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
