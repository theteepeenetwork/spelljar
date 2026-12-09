import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Spelljar is served at storyjar.co.uk/spelljar (SPEC §10), so every asset and
// route lives under this base path. Change it in one place: here.
export const BASE = "/spelljar/";

export default defineConfig({
  base: BASE,
  plugins: [react()],
  server: { port: 5183, strictPort: false },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
