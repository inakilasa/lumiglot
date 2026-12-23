import {
  type AsrManifest,
  MOONSHINE_TINY,
  type ModelCachePort,
  type ModelStoreDeps,
  WHISPER_TINY,
} from "@lumiglot/sync";
import { describe, expect, it } from "vitest";
import { AsrBundle, ORT_BINARY, ORT_BUILDS } from "./asr-bundle";

const ASYNCIFY = ORT_BUILDS.asyncify.binary;

const hex = (bytes: Uint8Array) => `h${bytes.join("-")}`;
const file = (path: string, bytes: Uint8Array) => ({
  path,
  bytes: bytes.length,
  sha256: hex(bytes),
});

const data = {
  "a.json": new Uint8Array([1, 2, 3]),
  "b.onnx": new Uint8Array([4, 5, 6, 7]),
  "c.onnx": new Uint8Array([3, 3]),
  [ORT_BINARY]: new Uint8Array([8, 9]),
  [ASYNCIFY]: new Uint8Array([7, 7, 7]),
};

// The manifest validates real SHA-256 strings only in `toFiles`; the bundle takes a built manifest.
const manifest: AsrManifest = {
  models: [
    {
      id: WHISPER_TINY,
      family: "whisper",
      languages: "*",
      dir: "model",
      repo: "r",
      revision: "v",
      files: [file("a.json", data["a.json"]), file("b.onnx", data["b.onnx"])],
    },
    {
      id: MOONSHINE_TINY,
      family: "moonshine",
      languages: ["en"],
      dir: "models/moon",
      repo: "m",
      revision: "w",
      files: [file("a.json", data["a.json"]), file("c.onnx", data["c.onnx"])],
    },
  ],
  runtimeFiles: [
    file(ORT_BINARY, data[ORT_BINARY]),
    file(ASYNCIFY, data[ASYNCIFY]),
    file("unused.mjs", new Uint8Array([1])),
  ],
};

function fakeDeps(): { deps: ModelStoreDeps; fetched: string[]; store: Map<string, Uint8Array> } {
  const store = new Map<string, Uint8Array>();
  const fetched: string[] = [];
  const cache: ModelCachePort = {
    get: async (key) => store.get(key),
    has: async (key) => store.has(key),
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
    const bundle = new AsrBundle(deps, "https://x.test/app/", "plain", manifest);
    const steps: number[] = [];
    await bundle.download(WHISPER_TINY, (done, total) => steps.push(done / total));

    expect(fetched).toEqual([
      "https://x.test/app/asr/model/a.json",
      "https://x.test/app/asr/model/b.onnx",
      `https://x.test/app/asr/ort/${ORT_BINARY}`,
    ]);
    expect(bundle.totalBytes(WHISPER_TINY)).toBe(9);
    expect(steps.at(-1)).toBe(1);
    expect([...steps].sort((a, b) => a - b)).toEqual(steps);
    expect(await bundle.status(WHISPER_TINY)).toEqual({ complete: true, missingBytes: 0 });
  });

  it("reports what is missing, and delete removes everything", async () => {
    const { deps, store } = fakeDeps();
    const bundle = new AsrBundle(deps, "https://x.test/", "plain", manifest);
    expect(await bundle.status(WHISPER_TINY)).toEqual({ complete: false, missingBytes: 9 });
    await bundle.download(WHISPER_TINY, () => undefined);
    expect(store.size).toBe(3);
    expect(await bundle.remove(WHISPER_TINY)).toBe(true);
    expect(store.size).toBe(0);
    expect((await bundle.status(WHISPER_TINY)).complete).toBe(false);
  });

  it("stops on a failed file and never stores it", async () => {
    const { deps, store } = fakeDeps();
    data["b.onnx"] = new Uint8Array([4, 5, 6, 8]); // same size, other hash than the manifest
    const bundle = new AsrBundle(deps, "https://x.test/", "plain", manifest);
    try {
      await expect(bundle.download(WHISPER_TINY, () => undefined)).rejects.toMatchObject({
        code: "hash",
      });
      expect(store.has("https://x.test/asr/model/b.onnx")).toBe(false);
    } finally {
      data["b.onnx"] = new Uint8Array([4, 5, 6, 7]);
    }
  });

  it("on a WebGPU device downloads the asyncify build instead (one runtime only)", async () => {
    const { deps, fetched } = fakeDeps();
    const bundle = new AsrBundle(deps, "https://x.test/", "asyncify", manifest);
    expect(bundle.totalBytes(WHISPER_TINY)).toBe(10);
    await bundle.download(WHISPER_TINY, () => undefined);
    expect(fetched.at(-1)).toBe(`https://x.test/asr/ort/${ASYNCIFY}`);
    expect(fetched).not.toContain(`https://x.test/asr/ort/${ORT_BINARY}`);
    expect(await bundle.installedBuild()).toBe("asyncify");
  });

  it("keeps a build already downloaded: no second runtime download", async () => {
    const { deps, fetched } = fakeDeps();
    await new AsrBundle(deps, "https://x.test/", "plain", manifest).download(
      WHISPER_TINY,
      () => undefined,
    );
    const later = new AsrBundle(deps, "https://x.test/", "asyncify", manifest);
    expect(await later.status(WHISPER_TINY)).toEqual({ complete: true, missingBytes: 0 });
    expect(await later.installedBuild()).toBe("plain");
    fetched.length = 0;
    await later.download(WHISPER_TINY, () => undefined);
    expect(fetched).toEqual([]);
  });

  it("switches plain → asyncify only after the new binary verified; a failure keeps plain", async () => {
    const { deps, store } = fakeDeps();
    const bundle = new AsrBundle(deps, "https://x.test/", "asyncify", manifest);
    await new AsrBundle(deps, "https://x.test/", "plain", manifest).download(
      WHISPER_TINY,
      () => undefined,
    );
    const good = data[ASYNCIFY];
    data[ASYNCIFY] = new Uint8Array([7, 7, 8]); // tampered
    try {
      await expect(bundle.switchRuntime("asyncify", () => undefined)).rejects.toMatchObject({
        code: "hash",
      });
      expect(await bundle.installedBuild()).toBe("plain");
    } finally {
      data[ASYNCIFY] = good;
    }
    await bundle.switchRuntime("asyncify", () => undefined);
    expect(await bundle.installedBuild()).toBe("asyncify");
    expect(store.has(`https://x.test/asr/ort/${ORT_BINARY}`)).toBe(false);
    expect(bundle.runtimeBytes("asyncify")).toBe(3);
  });

  it("keeps each model in its own folder and shares one runtime", async () => {
    const { deps, fetched, store } = fakeDeps();
    const bundle = new AsrBundle(deps, "https://x.test/", "plain", manifest);
    await bundle.download(WHISPER_TINY, () => undefined);
    fetched.length = 0;
    const steps: [number, number][] = [];
    await bundle.download(MOONSHINE_TINY, (done, total) => steps.push([done, total]));
    expect(fetched).toEqual([
      "https://x.test/asr/models/moon/a.json",
      "https://x.test/asr/models/moon/c.onnx",
    ]);
    expect(steps.at(-1)).toEqual([5, 5]); // the runtime is already there: not counted again
    expect(await bundle.installed()).toEqual([WHISPER_TINY, MOONSHINE_TINY]);
    expect(store.size).toBe(5);
  });

  it("deleting one model leaves the other working; the last one takes the runtime too", async () => {
    const { deps, store } = fakeDeps();
    const bundle = new AsrBundle(deps, "https://x.test/", "plain", manifest);
    await bundle.download(WHISPER_TINY, () => undefined);
    await bundle.download(MOONSHINE_TINY, () => undefined);
    expect(await bundle.remove(MOONSHINE_TINY)).toBe(false);
    expect([...store.keys()].some((k) => k.includes("/models/moon/"))).toBe(false);
    expect(await bundle.installed()).toEqual([WHISPER_TINY]);
    expect(await bundle.remove(WHISPER_TINY)).toBe(true);
    expect(store.size).toBe(0);
  });

  it("delete also removes another model's interrupted download, and then the runtime", async () => {
    const { deps, store } = fakeDeps();
    const bundle = new AsrBundle(deps, "https://x.test/", "plain", manifest);
    await bundle.download(WHISPER_TINY, () => undefined);
    store.set("https://x.test/asr/models/moon/a.json", data["a.json"]);
    expect(await bundle.remove(WHISPER_TINY)).toBe(true);
    expect(store.size).toBe(0);
  });

  it("a resumed download counts only the missing bytes, from 0 to 1", async () => {
    const { deps, store } = fakeDeps();
    store.set("https://x.test/asr/model/a.json", data["a.json"]);
    const bundle = new AsrBundle(deps, "https://x.test/", "plain", manifest);
    const missing = (await bundle.status(WHISPER_TINY)).missingBytes;
    const seen: [number, number][] = [];
    await bundle.download(WHISPER_TINY, (done, total) => seen.push([done, total]));
    expect(seen.every(([, total]) => total === missing)).toBe(true);
    expect(seen.at(-1)).toEqual([missing, missing]);
    expect(seen.map(([done]) => done)).toEqual(
      [...seen.map(([done]) => done)].sort((a, b) => a - b),
    );
  });

  it("an install from before ADR-0007 (asr/model/ + runtime) is Whisper, ready, no download", async () => {
    const { deps, fetched, store } = fakeDeps();
    store.set("https://x.test/asr/model/a.json", data["a.json"]);
    store.set("https://x.test/asr/model/b.onnx", data["b.onnx"]);
    store.set(`https://x.test/asr/ort/${ORT_BINARY}`, data[ORT_BINARY]);
    const bundle = new AsrBundle(deps, "https://x.test/", "plain", manifest);
    expect(await bundle.installed()).toEqual([WHISPER_TINY]);
    expect(await bundle.model(WHISPER_TINY).read("b.onnx")).toEqual(data["b.onnx"]);
    expect(fetched).toEqual([]);
  });
});
