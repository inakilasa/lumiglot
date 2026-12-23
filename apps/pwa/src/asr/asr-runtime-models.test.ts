import { MOONSHINE_TEXT_WINDOWS, MOONSHINE_TINY, WHISPER_TINY } from "@lumiglot/sync";
import { describe, expect, it, vi } from "vitest";
import { setup, signal } from "./asr-runtime.fixture";

describe("AsrRuntime: several models (ADR-0007)", () => {
  it("runs Moonshine on WASM only, never measures WebGPU for it", async () => {
    vi.useFakeTimers();
    try {
      // A device that would probe WebGPU for Whisper: asyncify build, adapter, user opted in.
      const { runtime, log, models, hooks, facts, saved } = setup({});
      const transcriber = runtime.createTranscriber(MOONSHINE_TINY, hooks);
      await transcriber.transcribe(new Float32Array(4), "en", signal());
      await transcriber.dispose();
      await vi.advanceTimersByTimeAsync(120_000);
      expect(log.filter((line) => line.startsWith("load"))).toEqual(["load wasm"]);
      expect(models).toEqual([MOONSHINE_TINY]);
      expect(facts["asr.speechModel"]).toBe(MOONSHINE_TINY);
      expect(facts["asr.backend"]).toBe("wasm (wasm-only-model)");
      expect(saved()).toBeUndefined(); // nothing measured, nothing remembered
    } finally {
      vi.useRealTimers();
    }
  });

  it("a session on another model frees the loaded one first: never two models in memory", async () => {
    const { runtime, log, models, hooks, alive } = setup({ webgpuAllowed: false });
    const first = runtime.createTranscriber(WHISPER_TINY, hooks);
    await first.transcribe(new Float32Array(4), "es", signal());
    await first.dispose();
    const second = runtime.createTranscriber(MOONSHINE_TINY, hooks);
    await second.transcribe(new Float32Array(4), "en", signal());
    expect(log).toEqual(["load wasm", "terminate wasm", "load wasm"]);
    expect(models).toEqual([WHISPER_TINY, MOONSHINE_TINY]);
    expect(alive()).toBe(1); // the Whisper worker was terminated before Moonshine loaded (log)
    await second.dispose();
  });

  it("a switch while another session runs ends that session (onUnavailable), never reloads it", async () => {
    const { runtime, log, hooks } = setup({ webgpuAllowed: false });
    const english = { onUnavailable: vi.fn() };
    const other = runtime.createTranscriber(WHISPER_TINY, hooks);
    await other.transcribe(new Float32Array(4), "es", signal());
    const moon = runtime.createTranscriber(MOONSHINE_TINY, english);
    expect(hooks.onUnavailable).toHaveBeenCalledTimes(1);
    expect(english.onUnavailable).not.toHaveBeenCalled();
    await expect(other.transcribe(new Float32Array(4), "es", signal())).rejects.toThrow();
    await moon.transcribe(new Float32Array(4), "en", signal());
    await other.dispose(); // already ended: no effect on the Moonshine session
    await moon.transcribe(new Float32Array(4), "en", signal());
    expect(log).toEqual(["load wasm", "terminate wasm", "load wasm"]);
    await moon.dispose();
  });

  it("Moonshine's transcriber asks for its shorter text windows, Whisper's keeps the default", () => {
    const { runtime, hooks } = setup({ webgpuAllowed: false });
    expect(runtime.createTranscriber(MOONSHINE_TINY, hooks).windows).toEqual(
      MOONSHINE_TEXT_WINDOWS,
    );
    expect(runtime.createTranscriber(WHISPER_TINY, hooks).windows).toBeUndefined();
    runtime.release();
  });

  it("the same model again keeps the loaded worker", async () => {
    const { runtime, log, hooks } = setup({ webgpuAllowed: false });
    const first = runtime.createTranscriber(MOONSHINE_TINY, hooks);
    await first.transcribe(new Float32Array(4), "en", signal());
    await first.dispose();
    const again = runtime.createTranscriber(MOONSHINE_TINY, hooks);
    await again.transcribe(new Float32Array(4), "en", signal());
    expect(log).toEqual(["load wasm"]);
    await again.dispose();
  });

  it("marks the crash guard for Moonshine like for Whisper", async () => {
    const { runtime, marks, hooks } = setup({ webgpuAllowed: false });
    const transcriber = runtime.createTranscriber(MOONSHINE_TINY, hooks);
    await transcriber.transcribe(new Float32Array(4), "en", signal());
    expect(marks).toEqual([
      "disarm", // switching from the default model frees it first (nothing was loaded)
      "arm session",
      "arm load",
      "arm read-files",
      "arm create-session",
      "arm first-window",
      "arm session",
    ]);
    runtime.release();
    expect(marks.at(-1)).toBe("disarm");
  });
});
