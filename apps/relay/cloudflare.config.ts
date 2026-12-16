// Deploy config for `cf deploy` (ADR-0002). Logs, traces and preview URLs stay off: the relay keeps nothing.
import { defineConfig } from "cf/config";
import * as entrypoint from "./src/index" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "lumiglot-relay",
    entrypoint,
    compatibilityDate: "2026-12-01",
    workersDev: true,
    previewUrls: false,
    logpush: false,
    observability: {
      enabled: false,
      logs: { enabled: false, invocationLogs: false, persist: false },
      traces: { enabled: false },
    },
  },
});
