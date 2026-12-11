// Dates are plain YYYY-MM-DD strings in the device's own time zone.
export type Weekday = "Monday" | "Tuesday" | "Wednesday" | "Thursday" | "Friday";
export const DAYS: Weekday[] = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function toISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function fromISO(iso: string): Date { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); }
export function todayISO(): string { return toISO(new Date()); }
export function addDays(iso: string, n: number): string { const d = fromISO(iso); d.setDate(d.getDate() + n); return toISO(d); }
export function daysBetween(a: string, b: string): number { return Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86400000); }

export function dayName(iso: string): string { return DAY_NAMES[fromISO(iso).getDay()]; }
/** "10 Dec" */
export function shortDate(iso: string): string { const d = fromISO(iso); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; }
/** "Thu 10 Dec" */
export function shortDayDate(iso: string): string { return `${dayName(iso).slice(0, 3)} ${shortDate(iso)}`; }
/** "Thursday 10 December" */
export function longDate(iso: string): string { const d = fromISO(iso); return `${dayName(iso)} ${d.getDate()} ${MONTHS_LONG[d.getMonth()]}`; }
/** "Thursday 10 December 2026" */
export function fullDate(iso: string): string { return `${longDate(iso)} ${fromISO(iso).getFullYear()}`; }

/** The next date (today included) that falls on the given weekday. */
export function nextWeekday(day: Weekday, from: string = todayISO()): string {
  const want = DAY_NAMES.indexOf(day);
  let iso = from;
  for (let i = 0; i < 7; i++) { if (fromISO(iso).getDay() === want) return iso; iso = addDays(iso, 1); }
  return from;
}
/** The Monday of the school week a date belongs to. A Saturday or Sunday belongs to the week about to start. */
export function schoolWeekMonday(iso: string = todayISO()): string {
  const day = fromISO(iso).getDay();
  return addDays(iso, day === 0 ? 1 : day === 6 ? 2 : 1 - day);
}
/** "today", "tomorrow", "in 3 days", "yesterday", "3 days ago" */
export function relativeDay(iso: string, from: string = todayISO()): string {
  const n = daysBetween(from, iso);
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}
