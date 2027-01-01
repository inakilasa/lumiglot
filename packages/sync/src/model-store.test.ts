import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { AsrFile } from "./asr-manifest";
import { ASR_MANIFEST, asrModel, toFiles, totalBytes } from "./asr-manifest";
import { type ModelCachePort, ModelStore, ModelStoreError } from "./model-store";

const sha256 = async (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const bytesOf = (text: string) => new TextEncoder().encode(text);
const fileFor = (path: string, content: Uint8Array): AsrFile => ({
  path,
  bytes: content.length,
  sha256: createHash("sha256").update(content).digest("hex"),
});

class MemoryCache implements ModelCachePort {
  readonly map = new Map<string, Uint8Array>();
  failPut: Error | undefined;
  /** Bodies handed out: a phone pays ~66 MB of memory for each full read of the model. */
  bodyReads = 0;
  async get(key: string) {
    const bytes = this.map.get(key);
    if (bytes) this.bodyReads += 1;
    return bytes;
  }
  async has(key: string) {
    return this.map.has(key);
  }
  async put(key: string, bytes: Uint8Array) {
    if (this.failPut) throw this.failPut;
    this.map.set(key, bytes);
  }
  async delete(key: string) {
    return this.map.delete(key);
  }
}

const A = bytesOf("alpha-file");
const B = bytesOf("beta-file-longer");
const FILES = [fileFor("a.bin", A), fileFor("b.bin", B)];
const BASE = "https://x.test/asr/model/";

function setup(served: Record<string, Uint8Array | number>) {
  const cache = new MemoryCache();
  const calls: string[] = [];
  const fetch = async (url: string) => {
    calls.push(url);
    const body = served[url.slice(BASE.length)];
    if (typeof body === "number") return new Response("", { status: body });
    if (!body) return new Response("", { status: 404 });
    return new Response(body.slice());
  };
  return { cache, calls, store: new ModelStore({ fetch, cache, sha256 }, BASE, FILES) };
}

const codeOf = (promise: Promise<unknown>) =>
  promise.then(
    () => "ok",
    (error: unknown) => (error instanceof ModelStoreError ? error.code : "other"),
  );

describe("ModelStore", () => {
  it("downloads, verifies, caches and reports progress", async () => {
    const { store, cache } = setup({ "a.bin": A, "b.bin": B });
    const seen: number[] = [];
    await store.download((p) => seen.push(p.doneBytes));
    expect(seen.at(-1)).toBe(A.length + B.length);
    expect(cache.map.size).toBe(2);
    expect((await store.status()).complete).toBe(true);
    expect(await store.read("a.bin")).toEqual(A);
  });

  it("rejects tampered bytes of the right length and stores nothing", async () => {
    const evil = bytesOf("ALPHA-file");
    const { store, cache } = setup({ "a.bin": evil, "b.bin": B });
    expect(await codeOf(store.download())).toBe("hash");
    expect(cache.map.size).toBe(0);
  });

  it("rejects a partial download (too short) and an oversized body", async () => {
    const short = setup({ "a.bin": A.slice(0, 4), "b.bin": B });
    expect(await codeOf(short.store.download())).toBe("size");
    expect(short.cache.map.size).toBe(0);
    const long = setup({ "a.bin": bytesOf("alpha-file-plus-more"), "b.bin": B });
    expect(await codeOf(long.store.download())).toBe("size");
  });

  it("keeps verified files after a failure and resumes at the missing one", async () => {
    const first = setup({ "a.bin": A, "b.bin": 503 });
    expect(await codeOf(first.store.download())).toBe("http");
    expect(first.cache.map.size).toBe(1);
    const served: Record<string, Uint8Array> = { "a.bin": A, "b.bin": B };
    const second = new ModelStore(
      {
        cache: first.cache,
        sha256,
        fetch: async (url) => new Response((served[url.slice(BASE.length)] as Uint8Array).slice()),
      },
      BASE,
      FILES,
    );
    await second.download();
    expect((await second.status()).complete).toBe(true);
  });

  it("maps a full-storage error to quota and leaves no entry", async () => {
    const { store, cache } = setup({ "a.bin": A, "b.bin": B });
    cache.failPut = Object.assign(new Error("full"), { name: "QuotaExceededError" });
    expect(await codeOf(store.download())).toBe("quota");
    expect(cache.map.size).toBe(0);
  });

  it("drops a cache entry that was altered after download", async () => {
    const { store, cache } = setup({ "a.bin": A, "b.bin": B });
    await store.download();
    cache.map.set(`${BASE}a.bin`, bytesOf("ALPHA-file"));
    expect(await codeOf(store.read("a.bin"))).toBe("hash");
    expect(cache.map.has(`${BASE}a.bin`)).toBe(false);
    expect(await codeOf(store.read("a.bin"))).toBe("missing");
    expect((await store.status()).missingBytes).toBe(A.length);
    // An entry altered in place is reported present until read() checks it (status is cheap).
    cache.map.set(`${BASE}b.bin`, bytesOf("BETA-file-longer"));
    expect((await store.status()).missingBytes).toBe(A.length);
    expect(await codeOf(store.read("b.bin"))).toBe("hash");
  });

  it("status() never reads a body (iPhone crash, presence of the verified entry only)", async () => {
    const { store, cache } = setup({ "a.bin": A, "b.bin": B });
    await store.download();
    cache.bodyReads = 0;
    expect((await store.status()).complete).toBe(true);
    cache.map.delete(`${BASE}b.bin`);
    expect((await store.status()).missingBytes).toBe(B.length);
    expect(cache.bodyReads).toBe(0);
  });

  it("read() reads the body once and still verifies it", async () => {
    const { store, cache } = setup({ "a.bin": A, "b.bin": B });
    await store.download();
    cache.bodyReads = 0;
    expect(await store.read("a.bin")).toEqual(A);
    expect(cache.bodyReads).toBe(1);
  });

  it("rejects a declared or streamed oversize body and a cross-origin redirect", async () => {
    const cache = new MemoryCache();
    const make = (respond: () => Response) =>
      new ModelStore({ cache, sha256, fetch: async () => respond() }, BASE, FILES);
    const declared = make(() => new Response(A, { headers: { "content-length": "999" } }));
    expect(await codeOf(declared.download())).toBe("size");
    const redirected = make(() => {
      const response = new Response(A);
      Object.defineProperty(response, "redirected", { value: true });
      Object.defineProperty(response, "url", { value: "https://evil.test/a.bin" });
      return response;
    });
    expect(await codeOf(redirected.download())).toBe("http");
    expect(cache.map.size).toBe(0);
  });

  it("stops between files when aborted and uses a body-less response", async () => {
    const { store } = setup({ "a.bin": A, "b.bin": B });
    const controller = new AbortController();
    controller.abort();
    expect(await codeOf(store.download(undefined, controller.signal))).toBe("aborted");
    const noBody = new ModelStore(
      {
        cache: new MemoryCache(),
        sha256,
        fetch: async (url) => {
          const response = new Response((url.endsWith("a.bin") ? A : B).slice());
          Object.defineProperty(response, "body", { value: null });
          return response;
        },
      },
      BASE,
      FILES,
    );
    await noBody.download();
    expect((await noBody.status()).complete).toBe(true);
  });

  it("reports abort and network failures, refuses unknown paths, removes everything", async () => {
    const controller = new AbortController();
    const cache = new MemoryCache();
    const aborting = new ModelStore(
      {
        cache,
        sha256,
        fetch: async () => {
          controller.abort();
          throw Object.assign(new Error("x"), { name: "AbortError" });
        },
      },
      BASE,
      FILES,
    );
    expect(await codeOf(aborting.download(undefined, controller.signal))).toBe("aborted");
    const offline = new ModelStore(
      {
        cache,
        sha256,
        fetch: async () => {
          throw new TypeError("Failed to fetch");
        },
      },
      BASE,
      FILES,
    );
    expect(await codeOf(offline.download())).toBe("network");
    const { store } = setup({ "a.bin": A, "b.bin": B });
    expect(await codeOf(store.read("../etc/passwd"))).toBe("missing");
    await store.download();
    await store.remove();
    expect((await store.status()).cachedFiles).toBe(0);
  });
});

describe("ASR_MANIFEST", () => {
  it("lists unique paths per model and the onnxruntime runtime files", () => {
    for (const model of ASR_MANIFEST.models) {
      const paths = model.files.map((f) => f.path);
      expect(new Set(paths).size).toBe(paths.length);
      expect(model.revision).toMatch(/^[0-9a-f]{40}$/);
      expect(paths).toContain(
        model.family === "citrinet" ? "model.onnx" : "onnx/encoder_model.onnx",
      );
    }
    expect(ASR_MANIFEST.runtimeFiles.length).toBe(4);
  });

  it("pins Whisper tiny (~66 MB, old folder) and Moonshine tiny (~55 MB, English only)", () => {
    const whisper = asrModel("whisper-tiny-fp32enc-q8dec");
    expect(whisper.dir).toBe("model"); // installs from before ADR-0007 keep working
    expect(whisper.languages).toBe("*");
    expect(totalBytes(whisper.files)).toBeGreaterThan(66_000_000);
    expect(totalBytes(whisper.files)).toBeLessThan(67_000_000);
    const moonshine = asrModel("moonshine-tiny-fp32enc-q8dec");
    expect(moonshine.family).toBe("moonshine");
    expect(moonshine.languages).toEqual(["en"]);
    expect(moonshine.dir).toBe("models/moonshine-tiny");
    expect(totalBytes(moonshine.files)).toBeGreaterThan(55_000_000);
    expect(totalBytes(moonshine.files)).toBeLessThan(56_000_000);
  });

  it("pins the French, Italian and Spanish Citrinet (~42 MB each, one language)", () => {
    for (const [id, language] of [
      ["citrinet-fr-int8w", "fr"],
      ["citrinet-it-int8w", "it"],
      ["citrinet-es-int8w", "es"],
    ] as const) {
      const model = asrModel(id);
      expect(model).toMatchObject({ family: "citrinet", languages: [language] });
      expect(totalBytes(model.files)).toBeGreaterThan(42_000_000);
      expect(totalBytes(model.files)).toBeLessThan(43_000_000);
    }
  });

  it("gives every model its own folder", () => {
    const dirs = ASR_MANIFEST.models.map((m) => `${m.dir}/`);
    for (const a of dirs) for (const b of dirs) if (a !== b) expect(b.startsWith(a)).toBe(false);
  });
});

describe("ASR manifest paths", () => {
  const entry = (path: string) => ({ path, sha256: "a".repeat(64), bytes: 1 });

  it("accepts plain relative paths", () => {
    expect(toFiles([entry("onnx/encoder_model.onnx"), entry("config.json")])).toHaveLength(2);
  });

  it("rejects traversal, encoded dots, empty segments, absolute paths and duplicates", () => {
    for (const bad of ["../x", "%2e%2e/x", ".%2E/x", "a//b", "./x", "/etc/passwd", "a/../b"]) {
      expect(() => toFiles([entry(bad)]), bad).toThrow();
    }
    expect(() => toFiles([entry("a.json"), entry("a.json")])).toThrow("Duplicate");
  });
});
