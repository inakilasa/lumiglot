import { defineConfig, devices } from "@playwright/test";

/**
 * Real speech model, not run in CI (M7b-T7): needs `apps/pwa/dist` built WITHOUT `VITE_FAKE_ASR`
 * and the verified model mirrored into `dist/asr/` (scripts/fetch-asr-model.mjs), plus a speech
 * WAV and its subtitles (scripts/asr-spike/make-testdata.py). Steps in e2e-asr/README.md.
 */
const PORT = 4174;

export default defineConfig({
  testDir: "e2e-asr",
  reporter: "line",
  timeout: 600_000,
  use: { baseURL: `http://localhost:${PORT}` },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `pnpm --filter @lumiglot/pwa preview --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
