import { defineConfig, devices } from "@playwright/test";

const PORT = 4173;

export default defineConfig({
  testDir: "e2e",
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: "line",
  use: { baseURL: `http://localhost:${PORT}` },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "pnpm --filter @lumiglot/pwa build && pnpm --filter @lumiglot/pwa preview",
    url: `http://localhost:${PORT}`,
    // The e2e build swaps the on-device speech model for a fake (no model download in tests).
    env: { VITE_FAKE_ASR: "1" },
    reuseExistingServer: false, // always test the current build
    timeout: 120_000,
  },
});
