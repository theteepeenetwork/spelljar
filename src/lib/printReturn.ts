// Where "Back" goes on a full-screen page (a printed output, a 1:1 check): the
// last screen the teacher was on before opening it (Tests, Print, a child's
// panel…). A page opened directly has no such screen, so it uses a default.
let last: string | null = null;
const NAMES: [RegExp, string][] = [[/^\/print/, "Print"], [/^\/progress/, "Progress"], [/^\/plan/, "the plan"], [/^\/settings/, "Settings"], [/^\/\?mode=check/, "1:1 checks"], [/^\/(\?|$)/, "Tests"]];
const FULL_SCREEN = /^\/(print\/|check\/|mark\/)/;

export function rememberScreen(pathAndSearch: string) { if (!FULL_SCREEN.test(pathAndSearch)) last = pathAndSearch; }
function named(to: string) { return { to, name: NAMES.find(([re]) => re.test(to))?.[1] ?? "Spelljar" }; }
export function printReturn(): { to: string; name: string } { return named(last ?? "/print"); }
export function checkReturn(): { to: string; name: string } { return named(last ?? "/?mode=check"); }
