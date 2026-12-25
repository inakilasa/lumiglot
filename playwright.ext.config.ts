import { defineConfig } from "@playwright/test";

/** Extension end-to-end (M8): Chromium with the unpacked E2E build on the extension's local test page. */
const PORT = 4180;

export default defineConfig({
  testDir: "e2e-ext",
  globalSetup: "./e2e-ext/build.ts",
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1, // one browser with the extension loaded at a time
  reporter: "line",
  use: { baseURL: `http://127.0.0.1:${PORT}` },
  webServer: [
    {
      command: `node apps/extension/test-page/serve.mjs ${PORT}`,
      url: `http://127.0.0.1:${PORT}/index.html`,
      reuseExistingServer: false,
      timeout: 20_000,
    },
    // The phone of the linked-tab test (M8-T5a): the real PWA, linked through the relay on local
    // workerd, never the production one. Same commands and ports as playwright.config.ts.
    {
      command: "pnpm --filter @lumiglot/pwa build && pnpm --filter @lumiglot/pwa preview",
      url: "http://localhost:4173",
      env: { VITE_FAKE_ASR: "1", VITE_LINK_RELAY_URL: "http://localhost:8787" },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: "pnpm --filter @lumiglot/relay exec vite --port 8787 --strictPort --host localhost",
      env: { LUMIGLOT_E2E_RELAY: "1" },
      port: 8787,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
