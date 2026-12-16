import { describe, expect, it } from "vitest";
import type { LocateResult } from "./engine-types";
import { SyncEngine } from "./sync-engine";
import {
  type Answer,
  CLIPS,
  type ClipSpec,
  FakeClock,
  fakeAudioSource,
  fakeTranscriber,
  perfectAnswer,
  renderClip,
  spokenText,
  syntheticFilm,
  WRONG_LOCK_MS,
} from "./testing";

// M5-T3b: SyncEngine.locate on synthetic clips with fake mic and fake transcribers.
// No model is downloaded anywhere: transcribers are pure functions of the clip.
const film = syntheticFilm();
const FORCE_ASR = { minMargin: 2 }; // the envelope never passes the gate: every lock needs ASR
const positions = (count: number) => Array.from({ length: count }, (_, k) => 45_000 + k * 171_377);

interface Trial {
  clip: ClipSpec;
  startMs: number;
  durationMs: number;
}

function render({ clip, startMs, durationMs }: Trial): Float32Array {
  return renderClip(film, { ...clip, mediaStartMs: startMs, durationMs });
}

async function run(
  trial: Trial,
  answer: Answer | undefined,
  policy: Record<string, number> = {},
): Promise<{ result: LocateResult; calls: number }> {
  const audio = render(trial);
  const transcriber = answer && fakeTranscriber(audio, trial.startMs, answer);
  const engine = new SyncEngine({
    audio: fakeAudioSource(audio),
    ...(transcriber && { transcriber }),
  });
  const result = await engine.locate(film.cues, { language: "en", budgetMs: 600_000, policy });
  return { result, calls: transcriber?.calls.length ?? 0 };
}

/** Signed error of a lock: film time claimed now − film time really playing now. */
function lockError(result: LocateResult, startMs: number): number {
  if (result.kind !== "locked") throw new Error(`expected a lock, got ${result.reason}`);
  return result.mediaTimeMs - (startMs + result.heardMs);
}

const trials = (count: number, durationMs: number) =>
  CLIPS.flatMap((clip) => positions(count).map((startMs) => ({ clip, startMs, durationMs })));

describe("SyncEngine.locate: envelope locks", () => {
  it.each(trials(2, 40_000).map((t) => [t.clip.id, t.startMs, t] as const))(
    "%s at %i ms: locks on the envelope at 30 s without calling ASR",
    async (_, startMs, trial) => {
      const { result, calls } = await run(trial, perfectAnswer(film));
      expect(result).toMatchObject({ kind: "locked", via: "envelope", asrCalls: 0 });
      expect(Math.abs(lockError(result, startMs))).toBeLessThan(WRONG_LOCK_MS);
      expect(calls).toBe(0);
    },
    60_000,
  );
});

describe("SyncEngine.locate: ASR confirms ambiguous starts", () => {
  it.each(trials(3, 60_000).map((t) => [t.clip.id, t.startMs, t] as const))(
    "%s at %i ms: a perfect transcriber picks the true peak",
    async (_, startMs, trial) => {
      const { result, calls } = await run(trial, perfectAnswer(film), FORCE_ASR);
      expect(result).toMatchObject({ kind: "locked", via: "asr" });
      expect(Math.abs(lockError(result, startMs))).toBeLessThan(WRONG_LOCK_MS);
      expect(calls).toBeGreaterThanOrEqual(1);
    },
    60_000,
  );

  it("a weak match (degraded transcript) locks only when a second window agrees", async () => {
    const trial = { clip: CLIPS[1] as ClipSpec, startMs: 387_754, durationMs: 70_000 };
    const audio = render(trial);
    const transcriber = fakeTranscriber(audio, trial.startMs, degradedAnswer);
    const engine = new SyncEngine({ audio: fakeAudioSource(audio), transcriber });
    const result = await engine.locate(film.cues, {
      language: "en",
      budgetMs: 600_000,
      policy: FORCE_ASR,
      strongAsrScore: 0.95, // degraded scores stay below: every lock needs two windows
    });
    expect(result).toMatchObject({ kind: "locked", via: "asr", asrCalls: 2 });
    expect(Math.abs(lockError(result, trial.startMs))).toBeLessThan(WRONG_LOCK_MS);
    expect(result.kind === "locked" && result.confidence.score).toBeLessThan(0.95);
  }, 60_000);

  it("after an abstention it keeps listening and confirms with a 12 s window", async () => {
    const trial = { clip: CLIPS[1] as ClipSpec, startMs: 216_377, durationMs: 70_000 };
    const audio = render(trial);
    let calls = 0;
    const transcriber = fakeTranscriber(audio, trial.startMs, (w) =>
      calls++ === 0 ? "you" : perfectAnswer(film)(w),
    );
    const engine = new SyncEngine({ audio: fakeAudioSource(audio), transcriber });
    const result = await engine.locate(film.cues, {
      language: "en",
      budgetMs: 600_000,
      policy: FORCE_ASR,
    });
    expect(result).toMatchObject({ kind: "locked", via: "asr", asrCalls: 2 });
    expect(Math.abs(lockError(result, trial.startMs))).toBeLessThan(WRONG_LOCK_MS);
    expect(transcriber.calls.map((c) => c.samples)).toEqual([128_000, 192_000]);
    expect(transcriber.calls.every((c) => c.language === "en")).toBe(true);
  }, 60_000);
});

/** Words from another scene of the same film (what a wrong-position "hit" looks like). */
const scene =
  (shiftMs: number): Answer =>
  (w) =>
    w ? spokenText(film, w.fromMs + shiftMs, w.toMs + shiftMs) : "";

/** Whisper in a noisy room: every 3rd word misheard, every 5th dropped. */
const degradedAnswer: Answer = (w) =>
  (w ? spokenText(film, w.fromMs, w.toMs) : "")
    .split(" ")
    .filter((_, i) => i % 5 !== 4)
    .map((word, i) => (i % 3 === 2 ? "uh" : word))
    .join(" ");

describe("SyncEngine.locate: bad transcribers never cause a wrong lock", () => {
  const cases: [string, Answer][] = [
    ["silent", () => ""],
    ["looping", () => "you you you you you you you you"],
    ["wrong text (scene +30 min)", scene(1_800_000)],
    ["wrong text (scene +10 min)", scene(600_000)],
    ["wrong language", () => "el tren sale a las nueve y nadie me dijo nada de la fiesta"],
    ["throwing", () => new Error("model crashed")],
  ];

  it.each(cases)(
    "%s: keeps listening to the end, no lock",
    async (name, answer) => {
      const trial = { clip: CLIPS[2] as ClipSpec, startMs: 387_754, durationMs: 80_000 };
      const { result, calls } = await run(trial, answer, FORCE_ASR);
      expect(result).toMatchObject({ kind: "undecided", reason: "ended" });
      expect(result.heardMs).toBe(80_000);
      expect(calls).toBeGreaterThanOrEqual(name === "throwing" ? 3 : 2);
      if (name === "throwing") expect(result).toMatchObject({ asrCalls: 3, asrErrors: 3 });
    },
    60_000,
  );

  it("without a transcriber, ambiguous starts never lock", async () => {
    const trial = { clip: CLIPS[0] as ClipSpec, startMs: 45_000, durationMs: 60_000 };
    const { result } = await run(trial, undefined, FORCE_ASR);
    expect(result).toMatchObject({ kind: "undecided", reason: "ended", asrCalls: 0 });
  }, 60_000);
});

describe("SyncEngine.locate: cancel and budget", () => {
  const trial = { clip: CLIPS[0] as ClipSpec, startMs: 45_000, durationMs: 50_000 };

  it("abort during a transcription rejects, aborts the transcriber and stops the mic", async () => {
    const audio = render(trial);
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
    const audio = render(trial);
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
    const audio = render(trial);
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
      const audio = render(trial);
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

describe("SyncEngine: input checks", () => {
  it("rejects audio that is not 16 kHz", () => {
    const audio = { ...fakeAudioSource(new Float32Array(1)), sampleRate: 44_100 };
    expect(() => new SyncEngine({ audio })).toThrow(RangeError);
  });

  it("rejects an empty track and a search range over 6 h", () => {
    const engine = new SyncEngine({ audio: fakeAudioSource(new Float32Array(1)) });
    const base = { language: "en", budgetMs: 1_000 };
    expect(() => engine.locate([], base)).toThrow(RangeError);
    expect(() => engine.locate(film.cues, { ...base, searchToMs: 7 * 3_600_000 })).toThrow(
      RangeError,
    );
  });
});

const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? Number.NaN;

async function benchRow(clip: ClipSpec, name: string, answer: Answer) {
  const outcomes = [];
  for (const startMs of positions(40)) {
    const { result } = await run({ clip, startMs, durationMs: 80_000 }, answer, FORCE_ASR);
    if (result.kind === "locked")
      outcomes.push({
        error: Math.abs(lockError(result, startMs)),
        heard: result.heardMs,
        calls: result.asrCalls,
      });
  }
  return {
    transcriber: name,
    clip: clip.id,
    asrLocks: outcomes.length,
    wrong: outcomes.filter((o) => o.error > WRONG_LOCK_MS).length,
    medianAbsErrorMs: median(outcomes.map((o) => o.error)),
    medianHeardMs: median(outcomes.map((o) => o.heard)),
    medianAsrCalls: median(outcomes.map((o) => o.calls)),
  };
}

describe("SyncEngine.locate: full grid (LUMIGLOT_BENCH=1)", () => {
  it.runIf(process.env.LUMIGLOT_BENCH === "1")(
    "forced ASR, 40 positions × 3 profiles, 80 s of audio each",
    async () => {
      const answers: [string, Answer][] = [
        ["perfect", perfectAnswer(film)],
        ["degraded (~40 % WER)", degradedAnswer],
        ["scene +30 min", scene(1_800_000)],
        ["scene +10 min", scene(600_000)],
        ["scene −45 min", scene(-2_700_000)],
        ["scene +5 min (hold-out)", scene(300_000)],
        ["scene +75 min (hold-out)", scene(4_500_000)],
      ];
      const rows = [];
      for (const [name, answer] of answers)
        for (const clip of CLIPS) rows.push(await benchRow(clip, name, answer));
      console.table(rows);
    },
    900_000,
  );
});
