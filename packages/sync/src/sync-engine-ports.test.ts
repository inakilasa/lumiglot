import { describe, expect, it } from "vitest";
import { SyncEngine } from "./sync-engine";
import {
  CLIPS,
  type ClipSpec,
  FakeClock,
  FORCE_ASR,
  fakeAudioSource,
  fakeTranscriber,
  film,
  perfectAnswer,
  renderTrial,
} from "./testing";

// M5-T3b: SyncEngine.locate cancel, budget and misbehaving ports (fake mic and transcribers).

describe("SyncEngine.locate: cancel and budget", () => {
  const trial = { clip: CLIPS[0] as ClipSpec, startMs: 45_000, durationMs: 50_000 };

  it("abort during a transcription rejects, aborts the transcriber and stops the mic", async () => {
    const audio = renderTrial(trial);
    const controller = new AbortController();
    const transcriber = fakeTranscriber(audio, trial.startMs, () => "", { hangUntilAborted: true });
    const source = fakeAudioSource(audio, { loop: true, paced: true });
    const engine = new SyncEngine({ audio: source, transcriber });
    const pending = engine.locate(film.cues, {
      language: "en",
      budgetMs: 600_000,
      policy: FORCE_ASR,
      signal: controller.signal,
    });
    while (transcriber.calls.length === 0) await new Promise((r) => setTimeout(r, 1));
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(source.signal?.aborted).toBe(true);
    await new Promise((r) => setTimeout(r, 1));
    const pulled = source.pulled;
    expect(source.released).toBe(true);
    await new Promise((r) => setTimeout(r, 5));
    expect(source.pulled).toBe(pulled);
  }, 60_000);

  it("an already aborted signal rejects before touching the mic", async () => {
    const source = fakeAudioSource(new Float32Array(16_000));
    const engine = new SyncEngine({ audio: source });
    const signal = AbortSignal.abort();
    await expect(
      engine.locate(film.cues, { language: "en", budgetMs: 1_000, signal }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(source.pulled).toBe(0);
  });

  it("gives up when the wall-clock budget runs out, and releases the mic", async () => {
    const clock = new FakeClock();
    const source = fakeAudioSource(new Float32Array(16_000), { loop: true, clock });
    const engine = new SyncEngine({ audio: source, clock: clock.now });
    const result = await engine.locate(film.cues, { language: "en", budgetMs: 20_000 });
    expect(result).toMatchObject({ kind: "undecided", reason: "budget" });
    expect(result.heardMs).toBeCloseTo(20_000, -3);
    await new Promise((r) => setTimeout(r, 1));
    expect(source.released).toBe(true);
  });
});

describe("SyncEngine.locate: misbehaving ports", () => {
  const trial = { clip: CLIPS[0] as ClipSpec, startMs: 45_000, durationMs: 50_000 };

  it("a stalled mic (no chunks, never ends) still gives up at the budget and is aborted", async () => {
    let signal: AbortSignal | undefined;
    const audio = {
      sampleRate: 16_000,
      async *stream(s: AbortSignal) {
        signal = s;
        await new Promise((_, reject) => s.addEventListener("abort", () => reject(s.reason)));
        yield new Float32Array(0); // never reached: rejects its pending read on abort
      },
    };
    const result = await new SyncEngine({ audio }).locate(film.cues, {
      language: "en",
      budgetMs: 50,
    });
    expect(result).toMatchObject({ kind: "undecided", reason: "budget", heardMs: 0 });
    expect(signal?.aborted).toBe(true);
    await new Promise((r) => setTimeout(r, 5)); // the rejected read must not surface
  });

  it("a hung transcriber after the audio ended gives up at the budget and is aborted", async () => {
    const audio = renderTrial(trial);
    const transcriber = fakeTranscriber(audio, trial.startMs, () => "", { hangUntilAborted: true });
    const engine = new SyncEngine({ audio: fakeAudioSource(audio), transcriber });
    const result = await engine.locate(film.cues, {
      language: "en",
      budgetMs: 1_500,
      policy: FORCE_ASR,
    });
    expect(result).toMatchObject({ kind: "undecided", reason: "budget", asrCalls: 1 });
  }, 60_000);

  it("an abort that lands with a lock still rejects", async () => {
    const audio = renderTrial(trial);
    const controller = new AbortController();
    const transcriber = fakeTranscriber(audio, trial.startMs, (w) => {
      controller.abort();
      return perfectAnswer(film)(w);
    });
    const engine = new SyncEngine({ audio: fakeAudioSource(audio), transcriber });
    const pending = engine.locate(film.cues, {
      language: "en",
      budgetMs: 600_000,
      policy: FORCE_ASR,
      signal: controller.signal,
    });
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  }, 60_000);

  it("ignores non-string and oversized transcripts (no lock, no hang)", async () => {
    const huge = "the train leaves at nine ".repeat(10_000);
    for (const text of [42 as unknown as string, huge]) {
      const audio = renderTrial(trial);
      const transcriber = { transcribe: async () => text };
      const engine = new SyncEngine({ audio: fakeAudioSource(audio), transcriber });
      const started = performance.now();
      const result = await engine.locate(film.cues, {
        language: "en",
        budgetMs: 600_000,
        policy: FORCE_ASR,
      });
      expect(result).toMatchObject({ kind: "undecided", reason: "ended" });
      expect(performance.now() - started).toBeLessThan(10_000);
    }
  }, 60_000);
});

describe("SyncEngine.locate: setup failures", () => {
  it("a source that throws when opened rejects, and leaves no timer behind", async () => {
    const audio = {
      sampleRate: 16_000,
      stream(): AsyncIterable<Float32Array> {
        throw new Error("mic denied");
      },
    };
    const engine = new SyncEngine({ audio });
    await expect(engine.locate(film.cues, { language: "en", budgetMs: 5 })).rejects.toThrow(
      "mic denied",
    );
  });

  it("an abort when the audio ends together with it still rejects", async () => {
    const controller = new AbortController();
    const audio = {
      sampleRate: 16_000,
      // biome-ignore lint/correctness/useYield: ends at once, aborting on the way out
      async *stream() {
        controller.abort();
      },
    };
    const engine = new SyncEngine({ audio });
    const pending = engine.locate(film.cues, {
      language: "en",
      budgetMs: 1_000,
      signal: controller.signal,
    });
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  });
});

describe("SyncEngine: input checks", () => {
  it("rejects audio that is not 16 kHz", () => {
    const audio = { ...fakeAudioSource(new Float32Array(1)), sampleRate: 44_100 };
    expect(() => new SyncEngine({ audio })).toThrow(RangeError);
  });

  it("rejects an empty track and a search range over 6 h", () => {
    const engine = new SyncEngine({ audio: fakeAudioSource(new Float32Array(1)) });
    const base = { language: "en", budgetMs: 1_000 };
    expect(() => engine.locate([], base)).toThrow(RangeError);
    expect(() => engine.locate(film.cues, { ...base, budgetMs: Number.POSITIVE_INFINITY })).toThrow(
      RangeError,
    );
    expect(() => engine.locate(film.cues, { ...base, searchToMs: 7 * 3_600_000 })).toThrow(
      RangeError,
    );
  });
});

describe("SyncEngine.locate: the transcriber's own text windows (ADR-0007)", () => {
  const trial = { clip: CLIPS[0] as ClipSpec, startMs: 45_000, durationMs: 5_000 };
  const options = { language: "en", budgetMs: 60_000 };

  it("uses the windows the transcriber carries, checked like options", async () => {
    const audio = renderTrial(trial);
    const transcriber = Object.assign(
      fakeTranscriber(audio, trial.startMs, () => ""),
      {
        windows: { maxWindowMs: 40_000 }, // invalid: proves the engine reads them
      },
    );
    const engine = new SyncEngine({ audio: fakeAudioSource(audio), transcriber });
    expect(() => engine.locate(film.cues, options)).toThrow(RangeError); // like bad options
  });

  it("lets LocateOptions.textWindows override them", async () => {
    const audio = renderTrial(trial);
    const transcriber = Object.assign(
      fakeTranscriber(audio, trial.startMs, () => ""),
      {
        windows: { maxWindowMs: 40_000 },
      },
    );
    const engine = new SyncEngine({ audio: fakeAudioSource(audio), transcriber });
    const result = await engine.locate(film.cues, {
      ...options,
      textWindows: { maxWindowMs: 8_000 },
    });
    expect(result.kind).toBe("undecided");
  });
});
