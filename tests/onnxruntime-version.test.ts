import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import manifest from "../packages/sync/src/asr-manifest.json";

// The app's onnxruntime code and the WASM files it loads must be the same version, and the one
// transformers.js brings, or speech models stop loading on the device (ADR-0022).
describe("onnxruntime-web", () => {
  it("is one version: the app's, the mirrored WASM's and transformers.js'", () => {
    const pwa = JSON.parse(readFileSync("apps/pwa/package.json", "utf8"));
    const version = pwa.dependencies["onnxruntime-web"];
    expect(manifest.runtime.package).toBe(`onnxruntime-web@${version}`);
    const lockfile = readFileSync("pnpm-lock.yaml", "utf8");
    const resolved = [...lockfile.matchAll(/^ {2}onnxruntime-web@([^:]+):/gm)].map((m) => m[1]);
    expect([...new Set(resolved)]).toEqual([version]);
  });
});
