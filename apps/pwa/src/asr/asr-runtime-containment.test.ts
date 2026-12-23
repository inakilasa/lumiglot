import { WHISPER_TINY } from "@lumiglot/sync";
import { describe, expect, it, vi } from "vitest";
import { settle, setup, signal } from "./asr-runtime.fixture";

// iPhone hotfix: the page died a few seconds after opening the player with the model downloaded.
describe("AsrRuntime: no WebGPU unless the user asked, crash mark around the model", () => {
  it("without the user's opt-in, a device with an adapter and the WebGPU build never probes", async () => {
    vi.useFakeTimers();
    try {
      const { runtime, log, hooks, facts } = setup({ webgpuAllowed: false });
      const transcriber = runtime.createTranscriber(WHISPER_TINY, hooks);
      await transcriber.transcribe(new Float32Array(4), "en", signal());
      await transcriber.dispose();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(log).toEqual(["load wasm"]);
      expect(facts["asr.backend"]).toBe("wasm (webgpu-off)");
    } finally {
      vi.useRealTimers();
    }
  });

  it("a saved WebGPU choice is ignored without the user's opt-in", async () => {
    const { runtime, log, hooks } = setup({
      webgpuAllowed: false,
      saved: { backend: "webgpu", why: "webgpu-faster" },
    });
    await runtime
      .createTranscriber(WHISPER_TINY, hooks)
      .transcribe(new Float32Array(1), "en", signal());
    expect(log).toEqual(["load wasm"]);
  });

  it("marks the session before the worker starts, clears it once the model is freed", async () => {
    const { runtime, log, hooks, marks } = setup({ build: "plain", idleMs: 20 });
    const transcriber = runtime.createTranscriber(WHISPER_TINY, hooks);
    expect(marks).toEqual(["arm session"]);
    expect(log).toEqual([]); // the mark is written before any worker exists
    await transcriber.transcribe(new Float32Array(1), "en", signal());
    await transcriber.dispose();
    expect(marks.at(-1)).toBe("arm session"); // still in memory until the idle release
    await vi.waitFor(() => expect(marks.at(-1)).toBe("disarm"));
    expect(log).toEqual(["load wasm", "terminate wasm"]);
  });

  it("keeps the mark while a model stopped mid-load is still loading or loaded", async () => {
    const { runtime, hooks, marks } = setup({
      build: "plain",
      script: { wasm: { ms: 1, load: "never" } },
    });
    const transcriber = runtime.createTranscriber(WHISPER_TINY, hooks);
    await settle();
    await transcriber.dispose(); // Stop tapped while the 66 MB load goes on
    expect(marks.at(-1)).toBe("arm load");
    runtime.release();
    expect(marks.at(-1)).toBe("disarm");
  });

  it("clears the mark when the model fails before any worker starts", async () => {
    const { runtime, hooks, marks } = setup({ build: "plain", failSpawnAt: 1 });
    runtime.createTranscriber(WHISPER_TINY, hooks);
    await vi.waitFor(() => expect(hooks.onUnavailable).toHaveBeenCalled());
    expect(marks.at(-1)).toBe("disarm");
  });

  it("clears the mark on release and on a handled failure", async () => {
    const released = setup({ build: "plain" });
    const transcriber = released.runtime.createTranscriber(WHISPER_TINY, released.hooks);
    await transcriber.transcribe(new Float32Array(1), "en", signal());
    released.runtime.release();
    expect(released.marks.at(-1)).toBe("disarm");

    const failing = setup({ build: "plain", script: { wasm: { ms: 1, load: "fail" } } });
    failing.runtime.createTranscriber(WHISPER_TINY, failing.hooks);
    await vi.waitFor(() => expect(failing.hooks.onUnavailable).toHaveBeenCalled());
    await settle();
    expect(failing.marks.at(-1)).toBe("disarm");
  });

  it("an opted-in WebGPU probe is marked as such while it runs", async () => {
    vi.useFakeTimers();
    try {
      const { runtime, marks } = setup({ script: { webgpu: { ms: 1, load: "never" } } });
      runtime.warm();
      await vi.advanceTimersByTimeAsync(20_001);
      expect(marks.at(-1)).toBe("arm probe");
      runtime.release();
      expect(marks.at(-1)).toBe("disarm");
    } finally {
      vi.useRealTimers();
    }
  });
});
