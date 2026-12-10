// Where "Back" on a printed output goes: the last screen the teacher was on
// before opening it (Check, Print, a child's panel…). A page opened directly
// has no such screen, so it goes back to the Print tab.
let last: string | null = null;
const NAMES: [RegExp, string][] = [[/^\/print/, "Print"], [/^\/progress/, "Progress"], [/^\/plan/, "Plan"], [/^\/settings/, "Settings"], [/^\/(\?|$)/, "Check"]];

export function rememberScreen(pathAndSearch: string) { if (!pathAndSearch.startsWith("/print/")) last = pathAndSearch; }
export function printReturn(): { to: string; name: string } {
  const to = last ?? "/print";
  return { to, name: NAMES.find(([re]) => re.test(to))?.[1] ?? "Spelljar" };
}
