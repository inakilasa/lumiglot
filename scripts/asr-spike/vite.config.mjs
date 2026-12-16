// M5-T2 spike page. `pnpm build` → dist/ (static: open it on a phone over HTTPS, README.md).
// ASR_SPIKE_OUT overrides the output dir (the agent builds into /tmp, disk is tight).
import { cpSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..");
const outDir = process.env.ASR_SPIKE_OUT ?? join(here, "dist");
// emptyOutDir wipes it: only accept a dist here or a folder under /tmp.
if (!(outDir === join(here, "dist") || /^\/tmp\/[\w.-]+$/.test(outDir))) {
  throw new Error(`ASR_SPIKE_OUT must be a folder directly under /tmp, got ${outDir}`);
}
// onnxruntime-web is a dependency of transformers.js, resolve it from there (pnpm layout).
const require = createRequire(join(here, "node_modules/@huggingface/transformers/package.json"));
const ortEntry = require.resolve("onnxruntime-web"); // .../onnxruntime-web/dist/<entry>
const ortDist = ortEntry.slice(0, ortEntry.lastIndexOf("/dist/") + "/dist".length);

/** Serve onnxruntime's WASM from our own origin (no CDN), like production must. */
const copyOrt = {
  name: "copy-ort-wasm",
  writeBundle() {
    mkdirSync(join(outDir, "ort"), { recursive: true });
    for (const file of [
      "ort-wasm-simd-threaded.asyncify.mjs",
      "ort-wasm-simd-threaded.asyncify.wasm",
    ]) {
      cpSync(join(ortDist, file), join(outDir, "ort", file));
    }
  },
};

/** Cross-origin isolation enables multi-threaded WASM (SharedArrayBuffer). */
const isolation = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "credentialless",
};

export default {
  root: here,
  base: "./",
  logLevel: "warn",
  resolve: {
    alias: {
      "@lumiglot/core": join(repo, "packages/core/src/index.ts"),
      "@lumiglot/subtitles": join(repo, "packages/subtitles/src/index.ts"),
      "@lumiglot/sync": join(repo, "packages/sync/src/index.ts"),
    },
  },
  build: { outDir, emptyOutDir: true, target: "es2022", chunkSizeWarningLimit: 2000 },
  plugins: [copyOrt],
  preview: { headers: process.env.ASR_SPIKE_ISOLATE === "0" ? {} : isolation },
};
