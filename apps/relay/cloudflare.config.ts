// Deploy config for `cf deploy` (ADR-0002, ADR-0009). Logs, traces and preview URLs stay off: the relay keeps nothing.
import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/index" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "lumiglot-relay",
    entrypoint,
    compatibilityDate: "2026-12-01",
    workersDev: true,
    previewUrls: false,
    logpush: false,
    // The project's TMDB token (ADR-0020), uploaded once from the dashboard or `--secrets-file`.
    env: { TMDB_TOKEN: bindings.secret() },
    // Linked-devices rooms: a SQLite-backed Durable Object class (the only backend on the Free
    // plan). Declaring it here is the class migration: the first `cf deploy` creates the
    // namespace. Removing it later needs `exports.durableObject({ state: "deleted" })`, and no
    // rollback can cross that change: turn rooms off with `roomsEnabled` instead.
    exports: {
      LinkRoom: exports.durableObject({ storage: "sqlite" }),
    },
    observability: {
      enabled: false,
      logs: { enabled: false, invocationLogs: false, persist: false },
      traces: { enabled: false },
    },
  },
});
