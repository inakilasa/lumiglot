import { describe, expect, it } from "vitest";
import type { ProbeEvent } from "./engine-types";
import { SyncEngine } from "./sync-engine";
import {
  type Answer,
  CLIPS,
  type ClipSpec,
  degrade,
  FORCE_ASR,
  lockError,
  perfectAnswer,
  renderTrial,
  runTrial,
  trialGrid,
  WRONG_LOCK_MS,
  wordy,
} from "./testing";
import { createRng } from "./testing/rng";
import { ClipMic, delayedTranscriber } from "./testing/text-bench/trial";

// SyncEngine.locate on synthetic clips with fake mic and fake transcribers (M5-T3b, M7b-T6).
// No model is downloaded anywhere: transcribers are pure functions of the clip. `wordy` has
// the same timing and audio as `film`, with lines in a made-up Zipf-distributed language.

describe("SyncEngine.locate: envelope only (no transcriber)", () => {
  it.each(trialGrid(2, 40_000).map((t) => [t.clip.id, t.startMs, t] as const))(
    "%s at %i ms: locks on the envelope at 30 s",
    async (_, startMs, trial) => {
      const { result } = await runTrial(trial, undefined);
      expect(result).toMatchObject({ kind: "locked", via: "envelope", asrCalls: 0 });
      expect(result.heardMs).toBe(30_000);
      expect(Math.abs(lockError(result, startMs))).toBeLessThan(WRONG_LOCK_MS);
    },
    60_000,
  );

  it("ambiguous starts never lock", async () => {
    const trial = { clip: CLIPS[0] as ClipSpec, startMs: 45_000, durationMs: 60_000 };
    const { result } = await runTrial(trial, undefined, FORCE_ASR);
    expect(result).toMatchObject({ kind: "undecided", reason: "ended", asrCalls: 0 });
  }, 60_000);
});

const wordyDegraded: Answer = (w) => degrade(String(perfectAnswer(wordy)(w)));

describe("SyncEngine.locate: text first", () => {
  it.each(trialGrid(2, 40_000).map((t) => [t.clip.id, t.startMs, t] as const))(
    "%s at %i ms: the words lock long before the envelope could",
    async (_, startMs, trial) => {
      for (const answer of [perfectAnswer(wordy), wordyDegraded]) {
        const { result } = await runTrial(trial, answer, FORCE_ASR, {}, wordy.cues);
        expect(result).toMatchObject({ kind: "locked", via: "asr" });
        expect(result.heardMs).toBeLessThan(30_000);
        expect(Math.abs(lockError(result, startMs))).toBeLessThan(WRONG_LOCK_MS);
      }
    },
    60_000,
  );

  it("a search range bounds the film time now, whatever the transcription delay", async () => {
    const trial = { clip: CLIPS[0] as ClipSpec, startMs: 45_000, durationMs: 60_000 };
    const searchFromMs = trial.startMs + 20_000; // the truth enters the range after 20 s
    const words = perfectAnswer(wordy);
    const { result } = await runTrial(trial, words, FORCE_ASR, { searchFromMs }, wordy.cues);
    expect(result.kind).toBe("locked");
    if (result.kind === "locked") expect(result.mediaTimeMs).toBeGreaterThanOrEqual(searchFromMs);
    expect(Math.abs(lockError(result, trial.startMs))).toBeLessThan(WRONG_LOCK_MS);
  }, 60_000);

  it("a slow transcriber (8 s per window): one at a time, fresh audio only, still locks", async () => {
    const trial = { clip: CLIPS[1] as ClipSpec, startMs: 387_754, durationMs: 60_000 };
    const audio = renderTrial(trial);
    const mic = new ClipMic(audio);
    const words = perfectAnswer(wordy);
    const asked: { fromMs: number; toMs: number }[] = [];
    let inFlight = 0;
    let maxInFlight = 0;
    const lookup = (fromMs: number, toMs: number) => {
      asked.push({ fromMs, toMs });
      return String(words({ fromMs, toMs }));
    };
    const slow = delayedTranscriber(mic, audio, trial.startMs, lookup, 8_000);
    const transcriber = {
      async transcribe(pcm: Float32Array, language: string, signal: AbortSignal) {
        maxInFlight = Math.max(maxInFlight, ++inFlight);
        try {
          return await slow.transcribe(pcm, language, signal);
        } finally {
          inFlight--;
        }
      },
    };
    const result = await new SyncEngine({ audio: mic, transcriber }).locate(wordy.cues, {
      language: "en",
      budgetMs: 600_000,
      policy: FORCE_ASR,
    });
    expect(result.kind).toBe("locked");
    expect(Math.abs(lockError(result, trial.startMs))).toBeLessThan(WRONG_LOCK_MS);
    expect(maxInFlight).toBe(1);
    expect(asked.length).toBeGreaterThanOrEqual(2);
    for (const [i, w] of asked.slice(1).entries())
      expect(w.fromMs).toBeGreaterThanOrEqual(asked[i]?.toMs ?? 0);
    expect(asked[0]?.toMs).toBeLessThan(trial.startMs + 20_000); // the scene opens on a pause
  }, 60_000);
});

describe("SyncEngine.locate: bad transcribers never cause a wrong lock", () => {
  const vocabulary = [...new Set(wordy.cues.flatMap((c) => c.text.split(" ")))];
  const rng = createRng(7);
  const randomWord = () => vocabulary[Math.floor(rng() * vocabulary.length)];
  const cases: [string, Answer][] = [
    ["silent", () => ""],
    ["looping", () => "you you you you you you you you"],
    [
      "words of no scene (random film words)",
      () => Array.from({ length: 12 }, randomWord).join(" "),
    ],
    ["wrong language", () => "el tren sale a las nueve y nadie me dijo nada de la fiesta"],
    ["throwing", () => new Error("model crashed")],
  ];

  it.each(cases)(
    "%s: keeps listening to the end, no lock",
    async (name, answer) => {
      const trial = { clip: CLIPS[2] as ClipSpec, startMs: 387_754, durationMs: 80_000 };
      const { result, calls } = await runTrial(trial, answer, FORCE_ASR, {}, wordy.cues);
      expect(result).toMatchObject({ kind: "undecided", reason: "ended" });
      expect(result.heardMs).toBe(80_000);
      if (name === "throwing") expect(result).toMatchObject({ asrCalls: 3, asrErrors: 3 });
      else expect(calls).toBeGreaterThanOrEqual(5);
    },
    60_000,
  );
});

describe("SyncEngine.locate: envelope gate while the words can decide (ADR-0006)", () => {
  // Envelope margin 0.069 at 30 s, persistent: enough without a model, not with one (0.2).
  const trial = { clip: CLIPS[0] as ClipSpec, startMs: 1_587_393, durationMs: 120_000 };

  it("a working transcriber that hears nothing: the envelope waits for a clearer peak", async () => {
    const { result } = await runTrial(trial, () => "");
    expect(result).toMatchObject({ kind: "locked", via: "envelope" });
    expect(result.heardMs).toBeGreaterThan(30_000);
    if (result.kind === "locked") expect(result.confidence.margin).toBeGreaterThanOrEqual(0.2);
    expect(Math.abs(lockError(result, trial.startMs))).toBeLessThan(WRONG_LOCK_MS);
  }, 60_000);

  it("a failing transcriber: back to the blind gate once it gave up", async () => {
    const events: ProbeEvent[] = [];
    const probe = (e: ProbeEvent) => events.push(e);
    const { result } = await runTrial(trial, () => new Error("no"), {}, { probe });
    const gaveUp = events.findIndex((e) => e.kind === "asr-skipped" && e.why === "failing");
    const gates = events.map((e) => (e.kind === "checkpoint" ? e.minMargin : undefined));
    expect(gaveUp).toBeGreaterThan(0);
    expect(
      gates
        .slice(0, gaveUp)
        .filter((g) => g !== undefined)
        .every((g) => g === 0.2),
    ).toBe(true);
    expect(
      gates
        .slice(gaveUp)
        .filter((g) => g !== undefined)
        .every((g) => g === 0.05),
    ).toBe(true);
    expect(result).toMatchObject({ kind: "locked", via: "envelope", asrErrors: 3 });
    expect(Math.abs(lockError(result, trial.startMs))).toBeLessThan(WRONG_LOCK_MS);
  }, 60_000);
});
