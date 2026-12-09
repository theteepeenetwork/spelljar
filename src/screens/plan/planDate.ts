// The date Plan a test works on: the class's next test day, or the week after
// when that day's test is already fully marked.
import { summariseTest } from "../../data/selectors";
import type { AppState } from "../../data/store";
import { addDays, nextTestDate, todayISO } from "../../lib/dates";

export function planDateFor(state: AppState, today: string = todayISO()): string {
  if (!state.klass) return today;
  let date = nextTestDate(state.klass.testDay, today);
  for (let i = 0; i < 12; i++) {
    const test = state.tests.find((t) => t.date === date);
    if (test && summariseTest(state, test).status === "marked") date = addDays(date, 7); else break;
  }
  return date;
}
