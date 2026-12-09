// Builds the sample class's storage once, so tests can put it on the device
// now that the app itself has no "sample class" button.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { createServer } from "vite";
import { SEED_FILE, SEED_TODAY } from "./seed-file";

export default async function globalSetup() {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error" });
  try {
    const mod = (await vite.ssrLoadModule("/e2e/seed-source.ts")) as { sampleStorage(today: string): Record<string, string> };
    mkdirSync(dirname(SEED_FILE), { recursive: true });
    writeFileSync(SEED_FILE, JSON.stringify(mod.sampleStorage(SEED_TODAY)));
  } finally { await vite.close(); }
}
