import { CITRINET_FR, MEL_BANDS } from "@lumiglot/sync";
import { describe, expect, it, vi } from "vitest";
import { createCitrinetTranscriber, type Ort } from "./citrinet";
import { warmUpLanguage } from "./probe-clip";
import type { VerifiedFiles } from "./runtime-config";

const PIECES = ["<unk>", "▁bon", "jour"];
const live = () => new AbortController().signal;
const seconds = (s: number) => new Float32Array(Math.round(s * 16_000));
/** Best class per step: "▁bon", blank, "jour". */
const scores = Float32Array.from(
  [1, 3, 2].flatMap((b) => [0, 1, 2, 3].map((k) => (k === b ? 0 : -9))),
);

function setup(output: unknown = scores) {
  const wasm: Record<string, unknown> = {};
  const run = vi.fn(async (_feeds: Record<string, { dims: number[] }>) => ({
    logprobs: { data: output },
  }));
  const release = vi.fn(async () => undefined);
  const create = vi.fn(async (_model: Uint8Array, _options: unknown) => ({ run, release }));
  class Tensor {
    constructor(
      readonly type: string,
      readonly data: unknown,
      readonly dims: number[],
    ) {}
  }
  const ort = { env: { wasm }, InferenceSession: { create }, Tensor } as unknown as Ort;
  const files: VerifiedFiles = {
    model: {
      read: async (path) =>
        path === "pieces.txt" ? new TextEncoder().encode(PIECES.join("\n")) : new Uint8Array([7]),
    },
    runtime: { read: async () => new Uint8Array([9]) },
  };
  const make = () =>
    createCitrinetTranscriber(CITRINET_FR, files, "https://app.test/", "plain", async () => ort);
  return { make, run, release, create, wasm };
}

describe("createCitrinetTranscriber", () => {
  it("runs on our own verified runtime files, one thread, and drops the binary after loading", async () => {
    const { make, create, wasm } = setup();
    await make();
    expect(wasm).toMatchObject({
      numThreads: 1,
      proxy: false,
      wasmPaths: { mjs: "https://app.test/asr/ort/ort-wasm-simd-threaded.mjs" },
    });
    expect(wasm.wasmBinary).toBeUndefined();
    expect(create).toHaveBeenCalledWith(
      new Uint8Array([7]),
      expect.objectContaining({ executionProviders: ["wasm"], enableCpuMemArena: false }),
    );
  });

  it("turns a window into features and the model's answer into words", async () => {
    const { make, run } = setup();
    const transcriber = await make();
    expect(await transcriber.transcribe(seconds(2), "fr-FR", live())).toBe("bonjour");
    expect(run.mock.calls[0]?.[0].audio_signal?.dims).toEqual([1, MEL_BANDS, 200]);
    expect(transcriber.windows).toMatchObject({ maxWindowMs: 6_000 });
  });

  it("abstains without running on another language or under a second of audio", async () => {
    const { make, run } = setup();
    const transcriber = await make();
    expect(await transcriber.transcribe(seconds(2), "it", live())).toBe("");
    expect(await transcriber.transcribe(seconds(0.5), "fr", live())).toBe("");
    expect(run).not.toHaveBeenCalled();
  });

  it("rejects an aborted window and an output that is not scores; frees the session", async () => {
    const { make, release } = setup("garbage");
    const transcriber = await make();
    await expect(transcriber.transcribe(seconds(2), "fr", AbortSignal.abort())).rejects.toThrow();
    await expect(transcriber.transcribe(seconds(2), "fr", live())).rejects.toThrow("unexpected");
    await transcriber.dispose();
    expect(release).toHaveBeenCalledOnce();
  });

  it("is warmed up in its own language, so the first real window finds it ready", () => {
    expect(warmUpLanguage(CITRINET_FR)).toBe("fr");
    expect(warmUpLanguage("whisper-tiny-fp32enc-q8dec")).toBe("en");
  });
});
