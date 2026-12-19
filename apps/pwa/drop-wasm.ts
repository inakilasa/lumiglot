import type { Plugin } from "vite";

/**
 * transformers.js references onnxruntime's WASM by `new URL(...)`, so the bundler would copy the
 * 27 MB file into `assets/`. The app never loads that copy (it points `wasmPaths` at the verified
 * mirror in `asr/ort/`, scripts/fetch-asr-model.mjs), so it must not be published twice.
 */
export function dropBundledWasm(): Plugin {
  return {
    name: "lumiglot-drop-bundled-wasm",
    apply: "build",
    generateBundle(_options, bundle) {
      for (const name of Object.keys(bundle)) {
        if (name.endsWith(".wasm")) delete bundle[name];
      }
    },
  };
}
