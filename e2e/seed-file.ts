import { fileURLToPath } from "node:url";
export const SEED_TODAY = "2026-12-09"; // the Wednesday the tests fix the clock to
export const SEED_FILE = fileURLToPath(new URL("./.seed/sample-storage.json", import.meta.url));
