import { WHISPER_TINY } from "@lumiglot/sync";
import { describe, expect, it, vi } from "vitest";
import { settle, setup, signal } from "./asr-runtime.fixture";
import { PROBE_CLIP } from "./probe-clip";

describe("AsrRuntime", () => {
  it("without the WebGPU build: WASM, warmed up with one window before any session", async () => {
    const { runtime, log, hooks, facts } = setup({ build: "plain" });
    runtime.warm();
    await vi.waitFor(() => expect(log).toEqual(["load wasm"]));
    const transcriber = runtime.createTranscriber(WHISPER_TINY, hooks);
    expect(await transcriber.transcribe(new Float32Array(4), "en", signal())).toBe(PROBE_CLIP.text);
    expect(facts["asr.backend"]).toBe("wasm (no-webgpu-runtime)");
    expect(facts["asr.loadMs"]).toEqual(expect.any(Number));
    expect(facts["asr.windowMs"]).toBe("last 2000, median 2000 (1)");
    expect(log).toEqual(["load wasm"]); // one load, no probe
  });

  it("WebGPU crashing later falls back to WASM for good, the session keeps its model", async () => {
    const { runtime, log, hooks, saved } = setup({
      saved: { backend: "webgpu", why: "webgpu-faster" },
      script: { webgpu: { ms: 400, crashAt: 2 } }, // window 1 = warm-up, 2 = first real one
    });
    const transcriber = runtime.createTranscriber(WHISPER_TINY, hooks);
    await expect(transcriber.transcribe(new Float32Array(1), "en", signal())).rejects.toMatchObject(
      {
        code: "crashed",
      },
    );
    expect(await transcriber.transcribe(new Float32Array(1), "en", signal())).toBe(PROBE_CLIP.text);
    expect(saved()).toMatchObject({ backend: "wasm", why: "webgpu-failed" });
    expect(log).toEqual(["load webgpu", "terminate webgpu", "load wasm"]);
    expect(hooks.onUnavailable).not.toHaveBeenCalled();
  });

  it("WebGPU failing to load falls back to WASM too", async () => {
    const { runtime, log, hooks } = setup({
      saved: { backend: "webgpu", why: "webgpu-faster" },
      script: { webgpu: { ms: 1, load: "fail" } },
    });
    await runtime
      .createTranscriber(WHISPER_TINY, hooks)
      .transcribe(new Float32Array(1), "en", signal());
    expect(log).toEqual(["load webgpu", "terminate webgpu", "load wasm"]);
  });

  it("WASM crashing ends speech recognition for the session: says so, no reload per window", async () => {
    const { runtime, log, hooks } = setup({
      build: "plain",
      script: { wasm: { ms: 1, crashAt: 2 } },
    });
    const transcriber = runtime.createTranscriber(WHISPER_TINY, hooks);
    await expect(transcriber.transcribe(new Float32Array(1), "en", signal())).rejects.toThrow();
    await settle();
    expect(hooks.onUnavailable).toHaveBeenCalled();
    await expect(transcriber.transcribe(new Float32Array(1), "en", signal())).rejects.toThrow();
    expect(log).toEqual(["load wasm", "terminate wasm"]);
  });

  it("a model that cannot load says so", async () => {
    const { runtime, hooks } = setup({ build: "plain", script: { wasm: { ms: 1, load: "fail" } } });
    const transcriber = runtime.createTranscriber(WHISPER_TINY, hooks);
    await vi.waitFor(() => expect(hooks.onUnavailable).toHaveBeenCalled());
    await expect(transcriber.transcribe(new Float32Array(1), "en", signal())).rejects.toThrow();
  });

  it("frees the worker when idle after the last session, and on release", async () => {
    vi.useFakeTimers();
    try {
      const { runtime, hooks, alive } = setup({ build: "plain", idleMs: 1_000 });
      const transcriber = runtime.createTranscriber(WHISPER_TINY, hooks);
      await transcriber.transcribe(new Float32Array(1), "en", signal());
      await vi.advanceTimersByTimeAsync(5_000);
      expect(alive()).toBe(1); // a session holds it
      await transcriber.dispose();
      await vi.advanceTimersByTimeAsync(1_001);
      expect(alive()).toBe(0);

      runtime.warm();
      await vi.advanceTimersByTimeAsync(10);
      expect(alive()).toBe(1);
      runtime.release();
      await vi.advanceTimersByTimeAsync(10);
      expect(alive()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("a release during loading drops the late model", async () => {
    const { runtime, alive } = setup({ build: "plain" });
    runtime.warm();
    runtime.release();
    await settle();
    await settle();
    expect(alive()).toBe(0);
  });

  it("deleting the model during a session is not reported as a failure", async () => {
    const { runtime, hooks } = setup({
      build: "plain",
      script: { wasm: { ms: 1, load: "never" } },
    });
    runtime.createTranscriber(WHISPER_TINY, hooks);
    await settle();
    runtime.reset();
    await settle();
    expect(hooks.onUnavailable).not.toHaveBeenCalled();
  });

  it("out of memory: no reload on warm-up (page shown again), only for a new session", async () => {
    const { runtime, log, hooks } = setup({
      build: "plain",
      script: { wasm: { ms: 1, crashAt: 2, error: "memory" } },
    });
    const transcriber = runtime.createTranscriber(WHISPER_TINY, hooks);
    await expect(transcriber.transcribe(new Float32Array(1), "en", signal())).rejects.toMatchObject(
      {
        code: "memory",
      },
    );
    expect(hooks.onUnavailable).toHaveBeenCalled();
    runtime.warm();
    await settle();
    expect(log).toEqual(["load wasm", "terminate wasm"]);
    runtime.createTranscriber(WHISPER_TINY, hooks);
    await vi.waitFor(() => expect(log.at(-1)).toBe("load wasm"));
  });
});
