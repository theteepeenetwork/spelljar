// Finding your way round: Plan once tests exist, Back from a printed page,
// and the 1:1 check marking the way Classroom Hub does.
import { expect, test, type Page } from "@playwright/test";
import { fakeStoryJar, seedSampleClass } from "./helpers";

async function withSample(page: Page) {
  await fakeStoryJar(page, { signedIn: true });
  await page.clock.setFixedTime(new Date("2026-12-09T10:00:00"));
  await page.goto("./");
  await seedSampleClass(page);
}

test("Plan shows what is planned; replacing it is a deliberate second step", async ({ page }) => {
  await withSample(page);
  await page.goto("./plan");
  await expect(page.getByRole("heading", { name: /tests? (is|are) planned/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Replace with/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Print answer sheets" })).toBeVisible();

  await page.getByRole("button", { name: "Change the plan…" }).click();
  await expect(page.getByRole("button", { name: /^Replace with/ })).toBeVisible();
  await page.getByRole("button", { name: "Keep the plan as it is" }).click();
  await page.getByRole("link", { name: "Back to Tests", exact: true }).last().click();
  await expect(page).toHaveURL(/\/spelljar\/?$/);
});

test("Back on a printed page returns to the screen it was opened from", async ({ page }) => {
  await withSample(page);
  // From Check.
  await page.getByRole("link", { name: /^Print answer sheets/ }).first().click();
  await expect(page).toHaveURL(/\/print\/answer/);
  await page.getByRole("link", { name: "Back to Tests" }).click();
  await expect(page).toHaveURL(/\/spelljar\/?$/);
  // From the Print tab.
  await page.goto("./print");
  await page.getByRole("link", { name: /answer sheets/i }).first().click();
  await expect(page).toHaveURL(/\/print\/answer/);
  await page.getByRole("link", { name: "Back to Print" }).click();
  await expect(page).toHaveURL(/\/spelljar\/print$/);
  // Opened directly: there is nowhere to go back to, so the Print tab.
  await page.goto("./print/answer");
  await expect(page.getByRole("link", { name: "Back to Print" })).toBeVisible();
});

test("1:1 check: a tap turns the tile green, a second turns it red, a third clears it; secure gets a star", async ({ page }) => {
  await fakeStoryJar(page, { signedIn: true });
  await page.clock.setFixedTime(new Date("2026-12-09T10:00:00"));
  await page.goto("./");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole("textbox", { name: "Class name" }).fill("Year 3 Rowan");
  await page.getByRole("textbox", { name: /first names/i }).fill("Maya");
  await page.getByRole("button", { name: "Add 1 pupil" }).click();
  await page.getByRole("link", { name: "Start with 1:1 checks" }).click();
  await page.getByRole("link", { name: /Maya/ }).click();

  const the = page.getByRole("button", { name: /^the,/ });
  await expect(the).toHaveAttribute("data-state", "unchecked");
  await the.click();
  await expect(the).toHaveAttribute("data-state", "correct");
  await expect(the).toHaveAccessibleName(/right today/);
  await the.click();
  await expect(the).toHaveAttribute("data-state", "notyet");
  await expect(the).toHaveAccessibleName(/still learning today/);
  await the.click();
  await expect(the).toHaveAttribute("data-state", "unchecked");

  // Right today, and right again on another day: secure (twice is the default).
  await the.click();
  await page.clock.setFixedTime(new Date("2026-12-10T10:00:00"));
  await page.reload();
  const again = page.getByRole("button", { name: /^the,/ });
  await expect(again).toHaveAttribute("data-state", "correct");
  await again.click();
  await expect(again).toHaveAttribute("data-state", "secure");
  await expect(again.locator("svg")).toHaveCount(1); // the star
});

test("Flash cards for the class stack and cut, with a name card on top of each pile", async ({ page }) => {
  await withSample(page);
  await page.goto("./print/cards");
  // 30 children: three stacks of ten, each a sheet of name cards then ten sheets of words.
  await expect(page.locator(".pr-flash")).toHaveCount(33);
  const first = page.locator(".pr-flash").first();
  await expect(first.locator(".pr-card-cover")).toHaveCount(10);
  await expect(first.locator(".pr-card-sub").first()).toHaveText(/10 flash cards · stack 1, pile 1/);
  const name = (await first.locator(".pr-card-name").first().textContent())!;
  // The same child keeps the same place on the next sheet.
  await expect(page.locator(".pr-flash").nth(1).locator(".pr-card-label").first()).toContainText(name);

  await page.getByLabel("Layout").selectOption("pages");
  await expect(page.locator(".pr-flash")).toHaveCount(30);
  await expect(page.locator(".pr-card-cover")).toHaveCount(0);
});

test("Flash cards: a pack of 5 holds five different words for each child", async ({ page }) => {
  await withSample(page);
  await page.goto("./print/cards");
  await expect(page.getByLabel("Cards in a pack")).toHaveValue("10");
  await page.getByLabel("Cards in a pack").selectOption("5");
  await expect(page).toHaveURL(/pack=5/);
  // Three stacks of ten children: a sheet of name cards, then five sheets of words.
  await expect(page.locator(".pr-flash")).toHaveCount(18);
  const first = page.locator(".pr-flash").first();
  await expect(first.locator(".pr-card-sub").first()).toHaveText(/5 flash cards · stack 1, pile 1/);
  await expect(page.getByText(/5 cards in a pack · 18 pages/)).toBeVisible();

  // A page per child: five cards each, all different words.
  await page.getByLabel("Layout").selectOption("pages");
  await expect(page.locator(".pr-flash")).toHaveCount(30);
  for (const n of [0, 7, 29]) {
    const words = await page.locator(".pr-flash").nth(n).locator(".pr-card-word").allTextContents();
    expect(words).toHaveLength(5);
    expect(new Set(words).size).toBe(5);
  }

  // Back to ten: the choice leaves the link.
  await page.getByLabel("Cards in a pack").selectOption("10");
  await expect(page).not.toHaveURL(/pack=/);
  await expect(page.locator(".pr-flash").first().locator(".pr-card-word")).toHaveCount(10);
});

test("Sheets print in Storyjar Joined unless the class chooses print letters; missing letters sit on full-width lines", async ({ page }) => {
  await withSample(page);
  await page.goto("./print/missing");
  await expect(page.locator(".pr-out")).toHaveAttribute("data-hand", "joined");
  const sheet = page.locator(".pr-sheet").first();
  // One set of lines per word, as wide as the words above and below it, with the gapped word on it.
  const line = sheet.locator(".pr-miss .pr-hw").first();
  await expect(line.locator(".pr-hw-word .pr-gap").first()).toBeVisible();
  const [lineBox, bankBox] = [await line.boundingBox(), await sheet.locator(".pr-bank").boundingBox()];
  expect(Math.abs(lineBox!.width - bankBox!.width)).toBeLessThan(2);
  // The face really is the handwriting font, loaded, and not a fallback under its name.
  await page.evaluate(() => document.fonts.ready);
  const face = await line.locator(".pr-hw-word").evaluate((el) => ({ family: getComputedStyle(el).fontFamily.split(",")[0].replace(/["']/g, ""), loaded: [...document.fonts].some((f) => f.family.replace(/["']/g, "") === "Storyjar Joined" && f.status === "loaded") }));
  expect(face).toEqual({ family: "Storyjar Joined", loaded: true });
  // Nothing runs off any page.
  const over = await page.evaluate(() => Math.max(0, ...[...document.querySelectorAll(".pr-sheet")].map((s) => { const r = s.getBoundingClientRect(); return Math.max(0, ...[...s.querySelectorAll("*")].map((el) => { const b = el.getBoundingClientRect(); return b.height ? b.bottom - r.bottom : 0; })); })));
  expect(over).toBeLessThan(1);
  // A word to trace is the dotted cut.
  await page.goto("./print/trace");
  await expect(page.locator(".pr-hw-word--trace").first()).toHaveCSS("font-family", /^"?Storyjar Joined Dotted/);
  // The tick box prints this one in print letters.
  await page.getByRole("checkbox", { name: "Print letters" }).check();
  await expect(page.locator(".pr-out")).toHaveAttribute("data-hand", "print");
  await expect(page.locator(".pr-hw-word").first()).toHaveCSS("font-family", /^"?Andika/);
});

test("A booklet prints one A4 page per sheet, with no cover and no blank pages between children", async ({ page }) => {
  await withSample(page);
  await page.goto("./print/booklet?acts=missing,wordsearch");
  // 30 children, two activities each, nothing else.
  await expect(page.locator(".pr-sheet")).toHaveCount(60);
  await expect(page.getByText("spelling booklet")).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  const pdf = await page.pdf({ preferCSSPageSize: true });
  expect((pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length).toBe(60);
});

test("Word of the day prints a week of posters in one go, and there is no test day to choose", async ({ page }) => {
  await withSample(page);
  await page.goto("./print/wotd");
  // Monday to Friday, a different most-missed word on each.
  await expect(page.locator(".pr-sheet")).toHaveCount(5);
  for (const day of ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]) await expect(page.getByLabel(`${day}’s word`)).not.toHaveValue("");
  const words = await page.locator(".pr-wotd-word").allTextContents();
  expect(new Set(words).size).toBe(5);
  // Swapping one day's word changes that poster only.
  await page.getByLabel("Wednesday’s word").fill("because");
  await expect(page.locator(".pr-wotd-word").nth(2)).toHaveText("because");
  await expect(page.locator(".pr-wotd-word").nth(1)).toHaveText(words[1]);
  await page.evaluate(() => document.fonts.ready);
  const pdf = await page.pdf({ preferCSSPageSize: true });
  expect((pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length).toBe(5);

  await page.goto("./settings");
  await expect(page.getByText("Test day")).toHaveCount(0);
});
