// Bundles bench-entry.ts into one IIFE for the browser benchmark. Plain object on purpose:
// run through the PWA's vite (`pnpm --filter @lumiglot/pwa exec vite build --config ...`).
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));

export default {
  root: here,
  logLevel: "warn",
  build: {
    outDir: `${here}dist`,
    emptyOutDir: true,
    minify: false,
    lib: {
      entry: `${here}bench-entry.ts`,
      formats: ["iife"],
      name: "SyncBenchBundle",
      fileName: () => "bench.js",
    },
  },
};
