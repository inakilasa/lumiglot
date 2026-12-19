import type { AsrManifest, ModelCachePort, ModelStoreDeps } from "@lumiglot/sync";
import { describe, expect, it } from "vitest";
import { AsrBundle, ORT_BINARY } from "./asr-bundle";

const hex = (bytes: Uint8Array) => `h${bytes.join("-")}`;
const file = (path: string, bytes: Uint8Array) => ({
  path,
  bytes: bytes.length,
  sha256: hex(bytes),
});

const data = {
  "a.json": new Uint8Array([1, 2, 3]),
  "b.onnx": new Uint8Array([4, 5, 6, 7]),
  [ORT_BINARY]: new Uint8Array([8, 9]),
};

// The manifest validates real SHA-256 strings only in `toFiles`; the bundle takes a built manifest.
const manifest: AsrManifest = {
  model: { id: "m", repo: "r", revision: "v" },
  modelFiles: [file("a.json", data["a.json"]), file("b.onnx", data["b.onnx"])],
  runtimeFiles: [file(ORT_BINARY, data[ORT_BINARY]), file("unused.mjs", new Uint8Array([1]))],
};

function fakeDeps(): { deps: ModelStoreDeps; fetched: string[]; store: Map<string, Uint8Array> } {
  const store = new Map<string, Uint8Array>();
  const fetched: string[] = [];
  const cache: ModelCachePort = {
    get: async (key) => store.get(key),
    put: async (key, bytes) => void store.set(key, bytes),
    delete: async (key) => store.delete(key),
  };
  return {
    store,
    fetched,
    deps: {
      cache,
      sha256: async (bytes) => hex(bytes),
      fetch: async (url) => {
        fetched.push(url);
        const name = url.split("/").pop() ?? "";
        const bytes = data[name as keyof typeof data];
        return bytes ? new Response(bytes) : new Response("no", { status: 404 });
      },
    },
  };
}

describe("AsrBundle", () => {
  it("downloads the model and only the WASM binary of the runtime, with overall progress", async () => {
    const { deps, fetched } = fakeDeps();
    const bundle = new AsrBundle(deps, "https://x.test/app/", manifest);
    const steps: number[] = [];
    await bundle.download((done, total) => steps.push(done / total));

    expect(fetched).toEqual([
      "https://x.test/app/asr/model/a.json",
      "https://x.test/app/asr/model/b.onnx",
      `https://x.test/app/asr/ort/${ORT_BINARY}`,
    ]);
    expect(bundle.totalBytes).toBe(9);
    expect(steps.at(-1)).toBe(1);
    expect([...steps].sort((a, b) => a - b)).toEqual(steps);
    expect(await bundle.status()).toEqual({ complete: true, missingBytes: 0 });
  });

  it("reports what is missing, and delete removes everything", async () => {
    const { deps, store } = fakeDeps();
    const bundle = new AsrBundle(deps, "https://x.test/", manifest);
    expect(await bundle.status()).toEqual({ complete: false, missingBytes: 9 });
    await bundle.download(() => undefined);
    expect(store.size).toBe(3);
    await bundle.remove();
    expect(store.size).toBe(0);
    expect((await bundle.status()).complete).toBe(false);
  });

  it("stops on a failed file and never stores it", async () => {
    const { deps, store } = fakeDeps();
    data["b.onnx"] = new Uint8Array([4, 5, 6, 8]); // same size, other hash than the manifest
    const bundle = new AsrBundle(deps, "https://x.test/", manifest);
    try {
      await expect(bundle.download(() => undefined)).rejects.toMatchObject({ code: "hash" });
      expect(store.has("https://x.test/asr/model/b.onnx")).toBe(false);
    } finally {
      data["b.onnx"] = new Uint8Array([4, 5, 6, 7]);
    }
  });
});
