// The core loop from reference/P-Prototype: plan a test, mark three children,
// Progress updates. Runs against the production build served under /spelljar.
import { expect, test, type Page } from "@playwright/test";
import { fakeStoryJar, seedSampleClass } from "./helpers";

const WEDNESDAY = new Date("2026-12-09T10:00:00"); // a test planned today is dated today; the sample class has one planned for Thursday 10 Dec

// A signed-in teacher with nothing in their account yet: first run opens at step 2.
async function freshStart(page: Page) {
  await fakeStoryJar(page, { signedIn: true });
  await page.clock.setFixedTime(WEDNESDAY);
  await page.goto("./");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
}

async function addClass(page: Page, names: string[]) {
  await page.getByRole("textbox", { name: "Class name" }).fill("Year 3 Rowan");
  await page.getByRole("textbox", { name: /first names/i }).fill(names.join("\n"));
  await page.getByRole("button", { name: `Add ${names.length} pupils` }).click();
}

const tile = (page: Page, n: number) => page.getByRole("button", { name: new RegExp(`^${n}, `) });

test("plan a test, mark three children, Progress updates", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await freshStart(page);

  // First run: add the class. Everyone starts on set 1.
  await expect(page.getByRole("heading", { name: "Add your class" })).toBeVisible();
  await expect(page.getByText("Step 2 of 2 · Your class")).toBeVisible();
  await expect(page.getByText(/sample class/i)).toHaveCount(0);
  await expect(page.getByText(/Classroom Hub/)).toHaveCount(0);
  await addClass(page, ["Maya", "Oliver", "Noah"]);

  // "{Class} is in", then straight to planning.
  await expect(page.getByRole("heading", { name: "Year 3 Rowan is in" })).toBeVisible();
  await expect(page.getByText("3 pupils added.")).toBeVisible();
  await page.getByRole("link", { name: "Plan your first test" }).click();

  // Plan: one suggested whole-class test on sets 1–2, 20 words each. One Create action.
  await expect(page).toHaveURL(/\/spelljar\/plan$/);
  const whole = page.getByRole("checkbox", { name: /^Whole class, 3 pupils/ });
  await expect(whole).toBeChecked();
  await expect(whole).toHaveAccessibleName(/First 100 · sets 1–2/);
  await page.getByRole("button", { name: "Create 1 test" }).click();

  // Home now shows the test, dated the day it was planned, with printing as the next step.
  await expect(page).toHaveURL(/\/spelljar\/?$/);
  await expect(page.getByRole("heading", { name: /Wednesday\s+9 Dec/ })).toBeVisible();
  await expect(page.getByRole("list", { name: "Test week" }).locator('[aria-current="step"]')).toContainText("Print sheets");
  await page.getByRole("link", { name: "Mark Whole class" }).click();

  // Mark: children in alphabetical order, 20 numbered tiles, a live "Marking" pill.
  await expect(page.getByRole("heading", { level: 1, name: "Maya" })).toBeVisible();
  await expect(page.locator(".live-pill:visible")).toContainText("Marking");
  await expect(page.getByRole("button", { name: /Tap to change\.$/ })).toHaveCount(20);
  await expect(tile(page, 1)).toHaveAccessibleName("1, the: not marked. Tap to change.");

  // A tap cycles unmarked -> right -> not yet -> unmarked, and is on the device at once.
  await tile(page, 1).click();
  await expect(tile(page, 1)).toHaveAccessibleName("1, the: right. Tap to change.");
  const saved = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes("/sheet/")).map((k) => JSON.parse(localStorage.getItem(k)!).words));
  expect(saved).toEqual([{ the: "right" }]);
  await tile(page, 1).click();
  await expect(tile(page, 1)).toHaveAccessibleName("1, the: not yet. Tap to change.");
  await tile(page, 1).click();
  await expect(tile(page, 1)).toHaveAccessibleName("1, the: not marked. Tap to change.");

  // Maya: everything right.
  await page.getByRole("button", { name: "Rest all right" }).click();
  await expect(page.getByRole("button", { name: /: right\. Tap to change\.$/ })).toHaveCount(20);
  await page.getByRole("button", { name: "Next: Noah" }).click();

  // Noah: "said" (5) not yet, the rest right.
  await expect(page.getByRole("heading", { level: 1, name: "Noah" })).toBeVisible();
  await tile(page, 5).click(); await tile(page, 5).click();
  await expect(tile(page, 5)).toHaveAccessibleName("5, said: not yet. Tap to change.");
  await page.getByRole("button", { name: "Rest all right" }).click();
  await page.getByRole("button", { name: "Next: Oliver" }).click();

  // Oliver: "said" (5) and "was" (11) not yet, marked by keyboard; the rest right.
  await expect(page.getByRole("heading", { level: 1, name: "Oliver" })).toBeVisible();
  await tile(page, 5).focus(); await page.keyboard.press("Enter"); await page.keyboard.press("Space");
  await tile(page, 11).click(); await tile(page, 11).click();
  await expect(tile(page, 11)).toHaveAccessibleName("11, was: not yet. Tap to change.");
  await page.getByRole("button", { name: "Rest all right" }).click();
  await page.getByRole("button", { name: "Finish and see progress" }).click();

  // Progress updates.
  await expect(page).toHaveURL(/\/spelljar\/progress/);
  await expect(page.getByRole("heading", { level: 1, name: "Class progress" })).toBeVisible();
  await expect(page.getByText("View only")).toBeVisible();
  const summary = page.getByRole("region", { name: "Summary" });
  await expect(summary).toContainText(/1\s*moved up a set/);
  await expect(summary.getByRole("link", { name: "Maya" })).toBeVisible();
  // Maya moved past sets 1 and 2; Noah and Oliver are still on set 1 with 9 of 10 right.
  await expect(page.getByRole("button", { name: "Maya, set 1: secure" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Maya, set 2: secure" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Noah, set 1: 9 of 10 right" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Oliver, set 1: 9 of 10 right" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Oliver, set 2: 9 of 10 right" })).toBeVisible();
  // Most often wrong: "said", 2 of 3.
  const missed = page.locator("section, div").filter({ has: page.getByRole("heading", { name: "Most often wrong" }) }).last();
  await expect(missed).toContainText("said");
  await expect(missed).toContainText("2 of 3");

  // The Child panel opens from a name and is view only.
  await summary.getByRole("link", { name: "Maya" }).click();
  const panel = page.getByRole("dialog", { name: /Maya/ });
  await expect(panel).toContainText(/set 3/i);
  await panel.getByRole("button", { name: "Close" }).click();
  await expect(panel).toBeHidden();

  // Nothing is lost on reload, and Home lists the test as marked.
  await page.reload();
  await expect(page.getByRole("button", { name: "Noah, set 1: 9 of 10 right" })).toBeVisible();
  await page.getByRole("link", { name: "Tests", exact: true }).first().click();
  await expect(page.getByText("Last test")).toBeVisible();
  await expect(page.getByRole("region", { name: /Wednesday.s tests/ })).toContainText("All marked");
  await expect(page.getByRole("list", { name: "Test week" }).locator('[aria-current="step"]')).toContainText("See progress");
  expect(errors).toEqual([]);
});

test("deep links work under /spelljar and the sample class fills every screen", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await freshStart(page);
  await seedSampleClass(page);
  await expect(page.getByRole("heading", { name: /Thursday\s+10 Dec/ })).toBeVisible();

  for (const [path, heading] of [["progress", "Class progress"], ["plan", /Thursday/], ["print", /What do you need\?|Print/], ["settings", "Settings"]] as const) {
    await page.goto(`./${path}`); // a full page load, answered by the server's fallback
    await expect(page.getByRole("heading", { level: 1, name: heading }).first()).toBeVisible();
  }
  await page.goto("./progress");
  await expect(page.getByRole("region", { name: "Summary" })).toContainText(/6\s*moved up a set/);
  expect(errors).toEqual([]);
});

test("marking on a phone: 20 tiles fit, taps do not move the layout", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await freshStart(page);
  await seedSampleClass(page);
  await page.getByRole("link", { name: "Mark Main group" }).click();
  await expect(page.getByRole("button", { name: /Tap to change\.$/ })).toHaveCount(20);
  const before = await tile(page, 20).boundingBox();
  expect(before!.height).toBeGreaterThanOrEqual(48);
  expect(before!.y + before!.height).toBeLessThanOrEqual(844);
  await tile(page, 1).click(); await tile(page, 2).click(); await tile(page, 2).click();
  expect(await tile(page, 20).boundingBox()).toEqual(before);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("every response carries its own security headers (StoryJar's do not reach proxied pages)", async ({ request }) => {
  for (const path of ["./", "./progress", "./favicon.svg", "./assets/nope.js"]) {
    const h = (await request.get(path, { failOnStatusCode: false })).headers();
    expect(h["content-security-policy"], path).toContain("frame-ancestors 'none'");
    expect(h["content-security-policy"], path).toContain("script-src 'self';");
    expect(h["content-security-policy"], path).toContain("connect-src 'self'");
    expect(h["x-frame-options"], path).toBe("DENY");
    expect(h["x-content-type-options"], path).toBe("nosniff");
    expect(h["strict-transport-security"], path).toContain("max-age=");
    expect(h["x-robots-tag"], path).toContain("noindex");
  }
});
