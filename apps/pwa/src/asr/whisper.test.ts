import { ASR_MANIFEST } from "@lumiglot/sync";
import { describe, expect, it, vi } from "vitest";
import {
  createWhisperTranscriber,
  lazyTranscriber,
  type Runtime,
  type VerifiedFiles,
} from "./whisper";

const { repo, revision } = ASR_MANIFEST.model;

function setup(opts: { tampered?: boolean } = {}) {
  const calls: { audio: Float32Array; options: Record<string, unknown> }[] = [];
  const env = {
    remoteHost: "https://huggingface.co/",
    remotePathTemplate: "{model}/resolve/{revision}/",
    localModelPath: "/models/",
    backends: { onnx: { wasm: {} as Record<string, unknown> } },
  } as Record<string, unknown> & { backends: { onnx: { wasm: Record<string, unknown> } } };
  const pipeline = vi.fn(async () => {
    const run = async (audio: Float32Array, options: Record<string, unknown>) => {
      calls.push({ audio, options });
      return { text: " hello there" };
    };
    return Object.assign(run, { dispose: vi.fn(async () => undefined) });
  });
  const runtime = { env, pipeline } as unknown as Runtime;
  const files: VerifiedFiles = {
    model: {
      read: async (path) => {
        if (opts.tampered) throw new Error("failed verification");
        return new Uint8Array([path.length]);
      },
    },
    runtime: { read: async () => new Uint8Array([9, 9]) },
  };
  return { env, pipeline, calls, files, load: async () => runtime };
}

type FakeCache = { match(key: string): Promise<Response | undefined>; put(): Promise<void> };

describe("createWhisperTranscriber", () => {
  it("configures the runtime to use only our verified files, no network", async () => {
    const { env, files, load, pipeline } = setup();
    await createWhisperTranscriber(files, "https://app.test/lumiglot/", load);

    expect(env).toMatchObject({
      allowRemoteModels: false,
      useBrowserCache: false,
      useCustomCache: true,
      useWasmCache: false, // no blob: script, so the CSP needs no blob:
    });
    await expect((env.fetch as () => Promise<unknown>)()).rejects.toThrow("may not fetch");
    expect(env.backends.onnx.wasm).toMatchObject({
      numThreads: 1,
      proxy: false,
      wasmPaths: {
        mjs: "https://app.test/lumiglot/asr/ort/ort-wasm-simd-threaded.mjs",
        wasm: "https://app.test/lumiglot/asr/ort/ort-wasm-simd-threaded.wasm",
      },
    });
    expect(env.backends.onnx.wasm.wasmBinary).toEqual(new Uint8Array([9, 9]));
    expect(pipeline).toHaveBeenCalledWith(
      "automatic-speech-recognition",
      repo,
      expect.objectContaining({ device: "wasm", revision }),
    );
  });

  it("serves model files from the verifying store and nothing else", async () => {
    const { env, files, load } = setup();
    await createWhisperTranscriber(files, "https://app.test/", load);
    const cache = env.customCache as FakeCache;

    const hit = await cache.match(`https://huggingface.co/${repo}/resolve/${revision}/config.json`);
    expect(new Uint8Array((await hit?.arrayBuffer()) ?? new ArrayBuffer(0))).toEqual(
      new Uint8Array(["config.json".length]),
    );
    expect(await cache.match(`/models/${repo}/config.json`)).toBeDefined();
    expect(await cache.match("https://evil.test/config.json")).toBeUndefined();
    expect(
      await cache.match(`https://huggingface.co/other/model/resolve/${revision}/c.json`),
    ).toBeUndefined();
  });

  it("treats a file that failed verification as missing (the loader fails, never fetches)", async () => {
    const { env, files, load } = setup({ tampered: true });
    await createWhisperTranscriber(files, "https://app.test/", load);
    const cache = env.customCache as FakeCache;
    expect(
      await cache.match(`https://huggingface.co/${repo}/resolve/${revision}/config.json`),
    ).toBeUndefined();
  });

  it("transcribes with the film's language (BCP 47 primary subtag) and a token cap", async () => {
    const { files, load, calls } = setup();
    const transcriber = await createWhisperTranscriber(files, "https://app.test/", load);
    const text = await transcriber.transcribe(
      new Float32Array(4),
      "es-ES",
      new AbortController().signal,
    );
    expect(text).toBe(" hello there");
    expect(calls[0]?.options).toEqual({ language: "es", task: "transcribe", max_new_tokens: 96 });
  });

  it("does not transcribe after the session was stopped", async () => {
    const { files, load, calls } = setup();
    const transcriber = await createWhisperTranscriber(files, "https://app.test/", load);
    const stopped = new AbortController();
    stopped.abort();
    await expect(
      transcriber.transcribe(new Float32Array(4), "en", stopped.signal),
    ).rejects.toThrow();
    expect(calls).toHaveLength(0);
  });
});

describe("lazyTranscriber", () => {
  it("loads once in the background and reports a load failure", async () => {
    const onError = vi.fn();
    const create = vi.fn(async () => {
      throw new Error("no model");
    });
    const transcriber = lazyTranscriber(create, onError);
    await expect(
      transcriber.transcribe(new Float32Array(1), "en", new AbortController().signal),
    ).rejects.toThrow("no model");
    await transcriber.dispose();
    expect(create).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("delegates and disposes the loaded model", async () => {
    const dispose = vi.fn(async () => undefined);
    const transcriber = lazyTranscriber(async () => ({ transcribe: async () => "hi", dispose }));
    expect(
      await transcriber.transcribe(new Float32Array(1), "en", new AbortController().signal),
    ).toBe("hi");
    await transcriber.dispose();
    expect(dispose).toHaveBeenCalledTimes(1);
  });
});
