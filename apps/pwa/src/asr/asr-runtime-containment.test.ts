import { describe, expect, it, vi } from "vitest";
import { settle, setup, signal } from "./asr-runtime.fixture";

// iPhone hotfix: the page died a few seconds after opening the player with the model downloaded.
describe("AsrRuntime: no WebGPU unless the user asked, crash mark around the model", () => {
  it("without the user's opt-in, a device with an adapter and the WebGPU build never probes", async () => {
    vi.useFakeTimers();
    try {
      const { runtime, log, hooks, facts } = setup({ webgpuAllowed: false });
      const transcriber = runtime.createTranscriber(hooks);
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
    await runtime.createTranscriber(hooks).transcribe(new Float32Array(1), "en", signal());
    expect(log).toEqual(["load wasm"]);
  });

  it("marks the session before the worker starts and clears the mark when it is disposed", async () => {
    const { runtime, log, hooks, marks } = setup({ build: "plain" });
    const transcriber = runtime.createTranscriber(hooks);
    expect(marks).toEqual(["arm session"]);
    expect(log).toEqual([]); // the mark is written before any worker exists
    await transcriber.transcribe(new Float32Array(1), "en", signal());
    await transcriber.dispose();
    expect(marks.at(-1)).toBe("disarm");
  });

  it("clears the mark on release and on a handled failure", async () => {
    const released = setup({ build: "plain" });
    const transcriber = released.runtime.createTranscriber(released.hooks);
    await transcriber.transcribe(new Float32Array(1), "en", signal());
    released.runtime.release();
    expect(released.marks.at(-1)).toBe("disarm");

    const failing = setup({ build: "plain", script: { wasm: { ms: 1, load: "fail" } } });
    failing.runtime.createTranscriber(failing.hooks);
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
