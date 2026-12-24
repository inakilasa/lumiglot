// Bundles the Worker for `cf deploy`; settings live in cloudflare.config.ts.
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";

// The whole PWA end-to-end suite reaches the local relay from one address, so the per-client limit
// (30 connection attempts a minute) refused late tests. Only the dev SERVER started by the e2e suite
// (LUMIGLOT_E2E_RELAY=1, playwright.config.ts) raises it; `vite build` (what is deployed) never does.
export default defineConfig(({ command }) => ({
  plugins: [cloudflare()],
  define: {
    __E2E_CLIENT_ATTEMPTS__: JSON.stringify(
      command === "serve" && process.env.LUMIGLOT_E2E_RELAY === "1" ? 1_000 : null,
    ),
  },
}));
