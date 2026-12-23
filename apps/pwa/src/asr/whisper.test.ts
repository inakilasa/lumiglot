import { asrModel, WHISPER_TINY } from "@lumiglot/sync";
import { describe, expect, it, vi } from "vitest";
import { createWhisperTranscriber, type Runtime, type VerifiedFiles } from "./whisper";

const { repo, revision } = asrModel(WHISPER_TINY);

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
    await createWhisperTranscriber(files, "https://app.test/lumiglot/", undefined, load);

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
    expect(pipeline).toHaveBeenCalledWith(
      "automatic-speech-recognition",
      repo,
      expect.objectContaining({ device: "wasm", revision }),
    );
  });

  it("hands the WASM binary over for the load only, then lets it go (iPhone memory)", async () => {
    const { env, files, load, pipeline } = setup();
    let during: unknown;
    pipeline.mockImplementationOnce(async () => {
      during = env.backends.onnx.wasm.wasmBinary;
      return Object.assign(async () => ({ text: "" }), { dispose: vi.fn(async () => undefined) });
    });
    await createWhisperTranscriber(files, "https://app.test/", undefined, load);
    expect(during).toEqual(new Uint8Array([9, 9]));
    expect(env.backends.onnx.wasm.wasmBinary).toBeUndefined();
  });

  it("asks onnxruntime not to keep its memory arena and pattern (lower peak per window)", async () => {
    const { files, load, pipeline } = setup();
    await createWhisperTranscriber(files, "https://app.test/", undefined, load);
    expect(pipeline).toHaveBeenCalledWith(
      "automatic-speech-recognition",
      repo,
      expect.objectContaining({
        session_options: { enableCpuMemArena: false, enableMemPattern: false },
      }),
    );
  });

  it("serves the verified bytes as a stream, without a copy per file", async () => {
    const { env, files, load } = setup();
    const bytes = new Uint8Array([1, 2, 3]);
    files.model.read = async () => bytes;
    await createWhisperTranscriber(files, "https://app.test/", undefined, load);
    const hit = await (env.customCache as FakeCache).match(
      `https://huggingface.co/${repo}/resolve/${revision}/onnx/encoder_model.onnx`,
    );
    const chunk = await hit?.body?.getReader().read();
    expect(chunk?.value).toBe(bytes); // the same buffer: no third copy of 30 MB
    expect(hit?.headers.get("content-length")).toBe("3");
  });

  it("says when the files are read and when the ONNX sessions are being built", async () => {
    const { env, files, load, pipeline } = setup();
    const stages: string[] = [];
    pipeline.mockImplementationOnce(async () => {
      const cache = env.customCache as FakeCache;
      const base = `https://huggingface.co/${repo}/resolve/${revision}/`;
      await cache.match(`${base}config.json`);
      await cache.match(`${base}onnx/encoder_model.onnx`);
      stages.push("encoder read");
      await cache.match(`${base}onnx/decoder_model_merged_quantized.onnx`);
      return Object.assign(async () => ({ text: "" }), { dispose: vi.fn(async () => undefined) });
    });
    await createWhisperTranscriber(files, "https://app.test/", undefined, load, (stage) =>
      stages.push(stage),
    );
    expect(stages).toEqual(["read-files", "encoder read", "create-session"]);
  });

  it("serves model files from the verifying store and nothing else", async () => {
    const { env, files, load } = setup();
    await createWhisperTranscriber(files, "https://app.test/", undefined, load);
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
    await createWhisperTranscriber(files, "https://app.test/", undefined, load);
    const cache = env.customCache as FakeCache;
    expect(
      await cache.match(`https://huggingface.co/${repo}/resolve/${revision}/config.json`),
    ).toBeUndefined();
  });

  it("transcribes with the film's language (BCP 47 primary subtag) and a token cap", async () => {
    const { files, load, calls } = setup();
    const transcriber = await createWhisperTranscriber(files, "https://app.test/", undefined, load);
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
    const transcriber = await createWhisperTranscriber(files, "https://app.test/", undefined, load);
    const stopped = new AbortController();
    stopped.abort();
    await expect(
      transcriber.transcribe(new Float32Array(4), "en", stopped.signal),
    ).rejects.toThrow();
    expect(calls).toHaveLength(0);
  });

  it("runs WebGPU on the asyncify build only, with the same model files", async () => {
    const { env, files, load, pipeline } = setup();
    await createWhisperTranscriber(
      files,
      "https://app.test/",
      { backend: "webgpu", build: "asyncify" },
      load,
    );
    expect(env.backends.onnx.wasm.wasmPaths).toEqual({
      mjs: "https://app.test/asr/ort/ort-wasm-simd-threaded.asyncify.mjs",
      wasm: "https://app.test/asr/ort/ort-wasm-simd-threaded.asyncify.wasm",
    });
    expect(pipeline).toHaveBeenCalledWith(
      "automatic-speech-recognition",
      repo,
      expect.objectContaining({
        device: "webgpu",
        dtype: { encoder_model: "fp32", decoder_model_merged: "q8" },
      }),
    );
    await expect(
      createWhisperTranscriber(
        files,
        "https://app.test/",
        { backend: "webgpu", build: "plain" },
        load,
      ),
    ).rejects.toThrow("asyncify");
  });
});
