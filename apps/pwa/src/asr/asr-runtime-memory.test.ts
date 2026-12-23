import { WHISPER_TINY } from "@lumiglot/sync";
import { describe, expect, it, vi } from "vitest";
import { setup, signal } from "./asr-runtime.fixture";
import { PROBE_CLIP } from "./probe-clip";

// iPhone hotfix, PR 2: less time with the model in memory, and where a killed page stopped.
describe("AsrRuntime: memory during a session", () => {
  it("frees the model 30 s after the last window of a session and loads it again when asked", async () => {
    vi.useFakeTimers();
    try {
      const { runtime, log, hooks, marks } = setup({ build: "plain", sessionIdleMs: 30_000 });
      const transcriber = runtime.createTranscriber(WHISPER_TINY, hooks);
      await transcriber.transcribe(new Float32Array(4), "en", signal());
      await vi.advanceTimersByTimeAsync(29_000);
      expect(log).toEqual(["load wasm"]); // the follow loop may still ask soon
      await vi.advanceTimersByTimeAsync(1_001);
      expect(log).toEqual(["load wasm", "terminate wasm"]);
      expect(marks.at(-1)).toBe("disarm"); // no model in memory, session still listening
      const later = transcriber.transcribe(new Float32Array(4), "en", signal());
      await vi.advanceTimersByTimeAsync(10);
      expect(await later).toBe(PROBE_CLIP.text);
      expect(log).toEqual(["load wasm", "terminate wasm", "load wasm"]);
      expect(hooks.onUnavailable).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("a window still running is never cut by the free-up timer", async () => {
    vi.useFakeTimers();
    try {
      const { runtime, log, hooks } = setup({
        build: "plain",
        sessionIdleMs: 30_000,
        script: { wasm: { ms: 1, delayMs: 40_000 } }, // a slow phone: 40 s per answer
      });
      const text = runtime
        .createTranscriber(WHISPER_TINY, hooks)
        .transcribe(new Float32Array(4), "en", signal());
      await vi.advanceTimersByTimeAsync(120_001); // load, warm-up window, then the real one
      expect(await text).toBe(PROBE_CLIP.text);
      expect(log).toEqual(["load wasm"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("marks each load stage, so a page killed mid-load says where it stopped", async () => {
    const { runtime, hooks, marks } = setup({ build: "plain" });
    await runtime
      .createTranscriber(WHISPER_TINY, hooks)
      .transcribe(new Float32Array(1), "en", signal());
    expect(marks).toEqual([
      "arm session",
      "arm load",
      "arm read-files",
      "arm create-session",
      "arm first-window",
      "arm session",
    ]);
  });
});
