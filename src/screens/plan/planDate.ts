// The date Plan a test works on. Tests are planned as and when: a test that is
// planned and not yet marked is the one to carry on with; otherwise it is
// today, or the next day free of a test that already has marks.
import { summariseTest } from "../../data/selectors";
import type { AppState } from "../../data/store";
import { addDays, daysBetween, todayISO } from "../../lib/dates";

/** A planned test with no marks yet stays the one to carry on with for this many days after its date. */
const STILL_OPEN_DAYS = 14;

export function planDateFor(state: AppState, today: string = todayISO()): string {
  if (!state.klass) return today;
  const open = state.tests.find((t) => (t.date >= today || daysBetween(t.date, today) <= STILL_OPEN_DAYS) && !summariseTest(state, t).started);
  if (open) return open.date;
  let date = today;
  for (let i = 0; i < 12; i++) {
    const test = state.tests.find((t) => t.date === date);
    if (test && summariseTest(state, test).started) date = addDays(date, 1); else break;
  }
  return date;
}
