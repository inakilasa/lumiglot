import { WHISPER_TINY } from "@lumiglot/sync";
import { describe, expect, it, vi } from "vitest";
import { setup, signal } from "./asr-runtime.fixture";
import { PROBE_CAP_MS } from "./backend-probe";
import { PROBE_CLIP } from "./probe-clip";

describe("AsrRuntime: WebGPU measurement", () => {
  it("a session never waits for the measurement: WASM at once, WebGPU measured later when idle", async () => {
    vi.useFakeTimers();
    try {
      const { runtime, log, hooks, saved, peak } = setup({});
      const transcriber = runtime.createTranscriber(WHISPER_TINY, hooks);
      await transcriber.transcribe(new Float32Array(4), "en", signal());
      expect(log).toEqual(["load wasm"]); // served before any WebGPU work
      await vi.advanceTimersByTimeAsync(60_000);
      expect(log).toEqual(["load wasm"]); // never while a session holds the model
      await transcriber.dispose();
      await vi.advanceTimersByTimeAsync(20_001);
      expect(log).toEqual(["load wasm", "terminate wasm", "load webgpu"]); // WebGPU kept, no 3rd load
      expect(saved()).toMatchObject({
        backend: "webgpu",
        why: "webgpu-faster",
        wasmMs: 2_000,
        webgpuMs: 400,
      });
      expect(peak()).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("a session that starts during the probe stops it, gets WASM, and nothing is remembered", async () => {
    vi.useFakeTimers();
    try {
      const { runtime, log, hooks, saved, peak } = setup({
        script: { webgpu: { ms: 1, load: "never" } },
      });
      runtime.warm();
      await vi.advanceTimersByTimeAsync(20_001);
      expect(log).toEqual(["load wasm", "terminate wasm", "load webgpu"]);
      const transcriber = runtime.createTranscriber(WHISPER_TINY, hooks);
      const text = transcriber.transcribe(new Float32Array(4), "en", signal());
      await vi.advanceTimersByTimeAsync(10);
      expect(await text).toBe(PROBE_CLIP.text);
      expect(log).toEqual([
        "load wasm",
        "terminate wasm",
        "load webgpu",
        "terminate webgpu",
        "load wasm",
      ]);
      expect(saved()).toBeUndefined();
      expect(hooks.onUnavailable).not.toHaveBeenCalled();
      expect(peak()).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("stops the WebGPU window as soon as it can no longer win, and remembers it as slower", async () => {
    vi.useFakeTimers();
    try {
      const { runtime, log, saved } = setup({
        script: { wasm: { ms: 1_000, delayMs: 1_000 }, webgpu: { ms: 60_000, delayMs: 60_000 } },
      });
      runtime.warm();
      await vi.advanceTimersByTimeAsync(5_000 + 20_000); // WASM warm-up + idle wait
      // WebGPU: load (60 s) is over the load cap long before it answers.
      await vi.advanceTimersByTimeAsync(PROBE_CAP_MS + 1);
      expect(log).toContain("terminate webgpu");
      expect(saved()).toMatchObject({ backend: "wasm", why: "webgpu-slower", wasmMs: 1_000 });
    } finally {
      vi.useRealTimers();
    }
  });

  it("a WebGPU window slower than WASM / 1.25 is cut at that limit", async () => {
    vi.useFakeTimers();
    try {
      const { runtime, log, saved } = setup({
        script: { wasm: { ms: 1_000, delayMs: 1_000 }, webgpu: { ms: 5_000, delayMs: 5_000 } },
      });
      runtime.warm();
      await vi.advanceTimersByTimeAsync(3_000 + 20_000); // WASM load + 2 windows, idle wait
      await vi.advanceTimersByTimeAsync(9_900); // WebGPU load + warm-up window (10 s < cap)
      expect(saved()).toBeUndefined();
      await vi.advanceTimersByTimeAsync(100 + 1_051); // cut at 1000/1.25 + 250 ms margin
      expect(saved()).toMatchObject({ backend: "wasm", why: "webgpu-slower" });
      expect(log.at(-2)).toBe("terminate webgpu");
      expect(log.at(-1)).toBe("load wasm"); // warm again for the next session (idle reload)
    } finally {
      vi.useRealTimers();
    }
  });

  it("stays on WASM when WebGPU is wrong or there is no adapter", async () => {
    vi.useFakeTimers();
    try {
      const wrong = setup({ script: { webgpu: { ms: 100, text: " you you you" } } });
      wrong.runtime.warm();
      await vi.advanceTimersByTimeAsync(20_001);
      expect(wrong.saved()).toMatchObject({ backend: "wasm", why: "webgpu-wrong" });
      expect(wrong.log.at(-1)).toBe("load wasm");

      const none = setup({ adapter: false });
      none.runtime.warm();
      await vi.advanceTimersByTimeAsync(20_001);
      expect(none.log).toEqual(["load wasm"]);
      expect(none.saved()).toBeUndefined(); // not a measurement: checked again next time
    } finally {
      vi.useRealTimers();
    }
  });

  it("a remembered choice skips the probe", async () => {
    const { runtime, log, hooks } = setup({ saved: { backend: "webgpu", why: "webgpu-faster" } });
    await runtime
      .createTranscriber(WHISPER_TINY, hooks)
      .transcribe(new Float32Array(1), "en", signal());
    expect(log).toEqual(["load webgpu"]);
  });

  it("a release in the middle of the probe frees every worker and remembers nothing", async () => {
    vi.useFakeTimers();
    try {
      const { runtime, log, alive, saved } = setup({
        script: { webgpu: { ms: 1, load: "never" } },
      });
      runtime.warm();
      await vi.advanceTimersByTimeAsync(20_001);
      expect(log.at(-1)).toBe("load webgpu");
      expect(alive()).toBe(1);
      runtime.release();
      await vi.advanceTimersByTimeAsync(PROBE_CAP_MS + 1);
      expect(alive()).toBe(0);
      expect(saved()).toBeUndefined(); // not mistaken for a WebGPU failure
    } finally {
      vi.useRealTimers();
    }
  });

  it("a probe that fails on its own loads WASM again and keeps warming", async () => {
    vi.useFakeTimers();
    try {
      const { runtime, log, saved, alive } = setup({ failSpawnAt: 2 });
      runtime.warm();
      await vi.advanceTimersByTimeAsync(20_001);
      expect(saved()).toMatchObject({ backend: "wasm", why: "webgpu-failed" });
      expect(log).toEqual(["load wasm", "terminate wasm", "load wasm"]);
      expect(alive()).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("after WebGPU wins, the report shows WebGPU's load and windows, not WASM's", async () => {
    vi.useFakeTimers();
    try {
      const { runtime, hooks, facts } = setup({});
      runtime.warm();
      await vi.advanceTimersByTimeAsync(20_001);
      const transcriber = runtime.createTranscriber(WHISPER_TINY, hooks);
      await transcriber.transcribe(new Float32Array(1), "en", signal());
      expect(facts["asr.windowMs"]).toBe("last 400, median 400 (1)");
      expect(facts["asr.backend"]).toMatch(/^webgpu/);
    } finally {
      vi.useRealTimers();
    }
  });

  it("a new WebGPU runtime during a session waits for it to end before measuring again", async () => {
    const { runtime, hooks, log, alive } = setup({ build: "plain" });
    const transcriber = runtime.createTranscriber(WHISPER_TINY, hooks);
    await transcriber.transcribe(new Float32Array(1), "en", signal());
    runtime.runtimeChanged();
    expect(await transcriber.transcribe(new Float32Array(1), "en", signal())).toBe(PROBE_CLIP.text);
    expect(alive()).toBe(1);
    await transcriber.dispose();
    expect(alive()).toBe(0);
    expect(log).toEqual(["load wasm", "terminate wasm"]);
  });
});
