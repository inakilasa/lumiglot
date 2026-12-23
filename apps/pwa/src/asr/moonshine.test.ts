import { asrModel, MOONSHINE_TINY } from "@lumiglot/sync";
import { describe, expect, it, vi } from "vitest";
import { createMoonshineTranscriber } from "./moonshine";
import type { Runtime, VerifiedFiles } from "./runtime-config";

const { repo, revision } = asrModel(MOONSHINE_TINY);
const seconds = (s: number) => new Float32Array(Math.round(s * 16_000));

function setup(reply = " The quick brown fox.") {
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
      return { text: reply };
    };
    return Object.assign(run, { dispose: vi.fn(async () => undefined) });
  });
  const runtime = { env, pipeline } as unknown as Runtime;
  const files: VerifiedFiles = {
    model: { read: async (path) => new Uint8Array([path.length]) },
    runtime: { read: async () => new Uint8Array([9, 9]) },
  };
  return { env, pipeline, calls, files, load: async () => runtime };
}

type FakeCache = { match(key: string): Promise<Response | undefined> };
const live = () => new AbortController().signal;

describe("createMoonshineTranscriber", () => {
  it("loads Moonshine's pinned files on WASM, only from the verifying store", async () => {
    const { env, files, load, pipeline } = setup();
    await createMoonshineTranscriber(files, "https://app.test/", "plain", load);
    expect(env).toMatchObject({ allowRemoteModels: false, useWasmCache: false });
    expect(pipeline).toHaveBeenCalledWith(
      "automatic-speech-recognition",
      repo,
      expect.objectContaining({
        device: "wasm",
        revision,
        dtype: { encoder_model: "fp32", decoder_model_merged: "q8" },
        session_options: { enableCpuMemArena: false, enableMemPattern: false },
      }),
    );
    const cache = env.customCache as FakeCache;
    expect(
      await cache.match(`https://huggingface.co/${repo}/resolve/${revision}/config.json`),
    ).toBeDefined();
    expect(
      await cache.match(
        `https://huggingface.co/Xenova/whisper-tiny/resolve/${revision}/config.json`,
      ),
    ).toBeUndefined();
    expect(env.backends.onnx.wasm.wasmBinary).toBeUndefined(); // dropped after the load
  });

  it("caps generation by the audio length (6 tokens per second)", async () => {
    const { files, load, calls } = setup();
    const transcriber = await createMoonshineTranscriber(files, "https://app.test/", "plain", load);
    expect(await transcriber.transcribe(seconds(3), "en-US", live())).toBe("The quick brown fox.");
    expect(calls[0]?.options).toEqual({ max_new_tokens: 18 });
  });

  it("abstains on windows under 1 s and on films that are not in English", async () => {
    const { files, load, calls } = setup();
    const transcriber = await createMoonshineTranscriber(files, "https://app.test/", "plain", load);
    expect(await transcriber.transcribe(seconds(0.9), "en", live())).toBe("");
    expect(await transcriber.transcribe(seconds(3), "es", live())).toBe("");
    expect(calls).toHaveLength(0);
  });

  it("collapses loops and drops text the audio cannot hold (invented on noise or music)", async () => {
    const looping = setup("and then and then and then and then and then");
    const one = await createMoonshineTranscriber(
      looping.files,
      "https://app.test/",
      "plain",
      looping.load,
    );
    expect(await one.transcribe(seconds(2), "en", live())).toBe("and then");
    const invented = setup(Array.from({ length: 30 }, (_, k) => `w${k}`).join(" "));
    const two = await createMoonshineTranscriber(
      invented.files,
      "https://app.test/",
      "plain",
      invented.load,
    );
    expect(await two.transcribe(seconds(2), "en", live())).toBe("");
  });

  it("does not transcribe after the session was stopped", async () => {
    const { files, load, calls } = setup();
    const transcriber = await createMoonshineTranscriber(files, "https://app.test/", "plain", load);
    const stopped = new AbortController();
    stopped.abort();
    await expect(transcriber.transcribe(seconds(3), "en", stopped.signal)).rejects.toThrow();
    expect(calls).toHaveLength(0);
  });
});
