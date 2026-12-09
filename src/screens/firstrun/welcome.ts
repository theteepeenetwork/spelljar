// "{Class} is in": shown once, straight after a class is added on first run.
// Kept outside React state because adding the class swaps the whole app over
// from first run to the main routes in the same tick.
import { useSyncExternalStore } from "react";

export interface Added { name: string; count: number; }
let added: Added | null = null;
const listeners = new Set<() => void>();
function emit() { for (const fn of listeners) fn(); }

export function welcomeClass(a: Added) { added = a; emit(); }
export function dismissWelcome() { if (added) { added = null; emit(); } }
export function useWelcome(): Added | null {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn); }, () => added, () => added);
}
