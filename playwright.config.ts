import { defineConfig } from "@playwright/test";

const PORT = 4183;
export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  timeout: 60_000,
  fullyParallel: true,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${PORT}/spelljar/`, viewport: { width: 1280, height: 800 }, locale: "en-GB", timezoneId: "Europe/London" },
  webServer: {
    command: `npm run build && PORT=${PORT} node server.mjs`,
    url: `http://localhost:${PORT}/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
