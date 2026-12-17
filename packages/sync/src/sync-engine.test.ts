import { describe, expect, it } from "vitest";
import { SyncEngine } from "./sync-engine";
import {
  type Answer,
  CLIPS,
  type ClipSpec,
  degradedAnswer,
  FORCE_ASR,
  fakeAudioSource,
  fakeTranscriber,
  film,
  lockError,
  perfectAnswer,
  renderTrial,
  runEngineBench,
  runTrial,
  sceneAnswer,
  trialGrid,
  WRONG_LOCK_MS,
} from "./testing";

// M5-T3b: SyncEngine.locate on synthetic clips with fake mic and fake transcribers.
// No model is downloaded anywhere: transcribers are pure functions of the clip.

describe("SyncEngine.locate: envelope locks", () => {
  it.each(trialGrid(2, 40_000).map((t) => [t.clip.id, t.startMs, t] as const))(
    "%s at %i ms: locks on the envelope at 30 s without calling ASR",
    async (_, startMs, trial) => {
      const { result, calls } = await runTrial(trial, perfectAnswer(film));
      expect(result).toMatchObject({ kind: "locked", via: "envelope", asrCalls: 0 });
      expect(Math.abs(lockError(result, startMs))).toBeLessThan(WRONG_LOCK_MS);
      expect(calls).toBe(0);
    },
    60_000,
  );
});

describe("SyncEngine.locate: ASR confirms ambiguous starts", () => {
  it.each(trialGrid(3, 60_000).map((t) => [t.clip.id, t.startMs, t] as const))(
    "%s at %i ms: a perfect transcriber picks the true peak",
    async (_, startMs, trial) => {
      const { result, calls } = await runTrial(trial, perfectAnswer(film), FORCE_ASR);
      expect(result).toMatchObject({ kind: "locked", via: "asr" });
      expect(Math.abs(lockError(result, startMs))).toBeLessThan(WRONG_LOCK_MS);
      expect(calls).toBeGreaterThanOrEqual(1);
    },
    60_000,
  );

  it("a weak match (degraded transcript) locks only when a second window agrees", async () => {
    const trial = { clip: CLIPS[1] as ClipSpec, startMs: 387_754, durationMs: 70_000 };
    const audio = renderTrial(trial);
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
    const audio = renderTrial(trial);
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

describe("SyncEngine.locate: bad transcribers never cause a wrong lock", () => {
  const cases: [string, Answer][] = [
    ["silent", () => ""],
    ["looping", () => "you you you you you you you you"],
    ["wrong text (scene +30 min)", sceneAnswer(1_800_000)],
    ["wrong text (scene +10 min)", sceneAnswer(600_000)],
    ["wrong language", () => "el tren sale a las nueve y nadie me dijo nada de la fiesta"],
    ["throwing", () => new Error("model crashed")],
  ];

  it.each(cases)(
    "%s: keeps listening to the end, no lock",
    async (name, answer) => {
      const trial = { clip: CLIPS[2] as ClipSpec, startMs: 387_754, durationMs: 80_000 };
      const { result, calls } = await runTrial(trial, answer, FORCE_ASR);
      expect(result).toMatchObject({ kind: "undecided", reason: "ended" });
      expect(result.heardMs).toBe(80_000);
      expect(calls).toBeGreaterThanOrEqual(name === "throwing" ? 3 : 2);
      if (name === "throwing") expect(result).toMatchObject({ asrCalls: 3, asrErrors: 3 });
    },
    60_000,
  );

  it("without a transcriber, ambiguous starts never lock", async () => {
    const trial = { clip: CLIPS[0] as ClipSpec, startMs: 45_000, durationMs: 60_000 };
    const { result } = await runTrial(trial, undefined, FORCE_ASR);
    expect(result).toMatchObject({ kind: "undecided", reason: "ended", asrCalls: 0 });
  }, 60_000);
});

describe("SyncEngine.locate: full grid (LUMIGLOT_BENCH=1)", () => {
  it.runIf(process.env.LUMIGLOT_BENCH === "1")(
    "forced ASR, 40 positions × 3 profiles, 80 s of audio each",
    async () => {
      console.table(await runEngineBench());
    },
    900_000,
  );
});
