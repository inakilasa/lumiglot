import { defineConfig, devices } from "@playwright/test";

const PORT = 4173;
const RELAY_PORT = 8787;

export default defineConfig({
  testDir: "e2e",
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: "line",
  use: { baseURL: `http://localhost:${PORT}` },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "pnpm --filter @lumiglot/pwa build && pnpm --filter @lumiglot/pwa preview",
      url: `http://localhost:${PORT}`,
      // The e2e build swaps the on-device speech model for a fake (no model download in tests)
      // and links devices through the relay below, never the production one.
      env: {
        VITE_FAKE_ASR: "1",
        VITE_LINK_RELAY_URL: `http://localhost:${RELAY_PORT}`,
        // A Jellyfin address may be the mock server on localhost (e2e/jellyfin-mock.ts, ADR-0017).
        VITE_JELLYFIN_TEST: "1",
      },
      reuseExistingServer: false, // always test the current build
      timeout: 120_000,
    },
    {
      // The real relay Worker + linked-devices rooms on local workerd (Cloudflare Vite plugin).
      command: `pnpm --filter @lumiglot/relay exec vite --port ${RELAY_PORT} --strictPort --host localhost`,
      // The whole suite connects from one address: raise the per-client attempt limit on this local server only.
      env: { LUMIGLOT_E2E_RELAY: "1" },
      port: RELAY_PORT,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
