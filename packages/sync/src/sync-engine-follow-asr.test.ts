import { describe, expect, it } from "vitest";
import type { Transcriber } from "./engine-types";
import type { FollowEvent } from "./follow-types";
import { SyncEngine } from "./sync-engine";
import {
  CLIPS,
  type ClipSpec,
  FakeClock,
  FOLLOW_TRANSCRIBERS,
  fakeAudioSource,
  film,
  followTimeline,
  pausePoints,
  pauseTimeline,
  renderTimeline,
  runFollowBench,
  type Segment,
  seekTimeline,
  worseCorrections,
} from "./testing";

// M5-T4e: ASR inside the follow loop, with fake transcribers only (no model anywhere).

const quiet = CLIPS[0] as ClipSpec;
const { perfect, degraded, looping } = FOLLOW_TRANSCRIBERS;
const otherScene = FOLLOW_TRANSCRIBERS["other scene"];
const kinds = (events: FollowEvent[]) => events.map((e) => e.kind);
/** A seek of +2 min at this position is followed by a false pause (ADR-0003, T4c footnote 4). */
const FAR_SEEK_AT = 730_508;

describe("SyncEngine.follow + ASR: a false pause after an undetected seek (T4c gap)", () => {
  const segments = seekTimeline(FAR_SEEK_AT, 120_000);

  it("without ASR, the false pause leaves the clock farther off than no follow loop", async () => {
    const trial = await followTimeline(quiet, segments, 0);
    expect(trial.end.pauses).toBe(1);
    expect(Math.abs(trial.errorMs)).toBeGreaterThan(120_000 + 10_000);
  }, 60_000);

  it.each([
    ["perfect", perfect],
    ["degraded", degraded],
    ["other scene", otherScene],
  ])(
    "with a %s transcriber, the pause is undone (no worse than no loop) and `lost` raised",
    async (_, words) => {
      const trial = await followTimeline(quiet, segments, 0, {}, words);
      expect(trial.end).toMatchObject({ pauses: 1, unpauses: 1 });
      expect(Math.abs(trial.errorMs)).toBeLessThanOrEqual(120_000 + 250);
      const at = kinds(trial.events).indexOf("unpaused");
      expect(kinds(trial.events)[at + 1]).toBe("lost");
      expect(kinds(trial.events).filter((k) => k === "lost")).toHaveLength(1);
      const resume = trial.events.find((e) => e.kind === "asr");
      expect(resume).toMatchObject({ check: "resume", verdict: "refuted", moot: false });
    },
    60_000,
  );

  it("a looping transcriber (music) abstains: the T4c behaviour stays", async () => {
    const trial = await followTimeline(quiet, segments, 0, {}, looping);
    expect(trial.end.unpauses).toBe(0);
    expect(
      trial.events
        .filter((e) => e.kind === "asr")
        .every((e) => e.kind === "asr" && e.verdict === "abstain"),
    ).toBe(true);
  }, 60_000);
});

describe("SyncEngine.follow + ASR: real pauses", () => {
  const gaps = pausePoints(3).gap;

  it.each([
    ["perfect", perfect],
    ["other scene", otherScene],
  ])(
    "are kept with a %s transcriber (words not in the subtitles never undo one alone)",
    async (_, words) => {
      for (const at of gaps) {
        const trial = await followTimeline(quiet, pauseTimeline(at), 0, {}, words);
        expect(trial.end).toMatchObject({ pauses: 1, unpauses: 0 });
        expect(Math.abs(trial.errorMs)).toBeLessThan(400);
      }
    },
    120_000,
  );

  it("a perfect transcriber confirms the resume guess", async () => {
    const trial = await followTimeline(quiet, pauseTimeline(gaps[0] ?? 0), 0, {}, perfect);
    expect(trial.events.find((e) => e.kind === "asr")).toMatchObject({
      check: "resume",
      verdict: "clock",
    });
  }, 60_000);
});

describe("SyncEngine.follow + ASR: suspects", () => {
  const playing = (startMs: number): Segment[] => [{ play: startMs, ms: 130_000 }];

  it("a lock 20 s off relocates as soon as ASR picks the suspect (no second envelope check)", async () => {
    const at = 216_377;
    const without = await followTimeline(quiet, playing(at), -20_000);
    const trial = await followTimeline(quiet, playing(at), -20_000, {}, perfect);
    const relocated = trial.events.find((e) => e.kind === "relocated");
    const mismatch = trial.events.find((e) => e.kind === "mismatch");
    expect(relocated).toMatchObject({ via: "asr" });
    expect((relocated?.heardMs ?? 0) - (mismatch?.heardMs ?? 0)).toBeLessThan(1_000);
    const envelope = without.events.find((e) => e.kind === "relocated");
    expect(relocated?.heardMs ?? 0).toBeLessThan((envelope?.heardMs ?? 0) - 20_000);
    expect(Math.abs(trial.errorMs)).toBeLessThanOrEqual(250);
    expect(worseCorrections(trial, playing(at))).toBe(0);
  }, 60_000);

  it("words of another scene never relocate the clock", async () => {
    for (const [lockErrorMs, startMs] of [
      [-20_000, 216_377],
      [5_000, 559_131],
      [180_000, 901_885],
    ] as const) {
      const trial = await followTimeline(quiet, playing(startMs), lockErrorMs, {}, otherScene);
      const viaAsr = trial.events.filter((e) => e.kind === "relocated" && e.via === "asr");
      expect(viaAsr).toHaveLength(0);
      expect(worseCorrections(trial, playing(startMs))).toBe(0);
    }
  }, 120_000);
});

describe("SyncEngine.follow + ASR: the transcriber port", () => {
  const segments = seekTimeline(FAR_SEEK_AT, 120_000);
  const pcm = renderTimeline(quiet, segments);

  function follow(
    transcriber: Transcriber,
    options: { language?: string; signal?: AbortSignal } = { language: "en" },
  ) {
    const clock = new FakeClock();
    const audio = fakeAudioSource(pcm, { clock });
    const events: FollowEvent[] = [];
    const session = new SyncEngine({ audio, clock: clock.now, transcriber }).follow(film.cues, {
      lock: { mediaTimeMs: FAR_SEEK_AT, atMs: 0 },
      onEvent: (e) => events.push(e),
      ...options,
    });
    return { session, events, audio };
  }

  it("is not called without a language", async () => {
    let calls = 0;
    const { session } = follow(
      {
        transcribe: async () => {
          calls++;
          return "";
        },
      },
      {},
    );
    expect(await session.done).toMatchObject({ asrCalls: 0, unpauses: 0 });
    expect(calls).toBe(0);
  }, 60_000);

  it("a throwing transcriber is counted, then no longer called; following goes on", async () => {
    let calls = 0;
    const failing: Transcriber = {
      transcribe: async () => {
        calls++;
        throw new Error("model crashed");
      },
    };
    const { session, events } = follow(failing);
    const end = await session.done;
    expect(end).toMatchObject({ reason: "ended", unpauses: 0 });
    expect(end.asrErrors).toBe(end.asrCalls);
    expect(calls).toBe(end.asrCalls);
    expect(events.some((e) => e.kind === "asr" && e.verdict === "error")).toBe(true);
  }, 60_000);

  it("stop during a transcription aborts it and resolves `stopped`", async () => {
    const stop = new AbortController();
    let aborted = false;
    const hanging: Transcriber = {
      transcribe: (_pcm, _language, signal) =>
        new Promise((_, reject) => {
          signal.addEventListener("abort", () => {
            aborted = true;
            reject(signal.reason);
          });
          stop.abort();
        }),
    };
    const { session, audio } = follow(hanging, { language: "en", signal: stop.signal });
    expect(await session.done).toMatchObject({ reason: "stopped", asrCalls: 1 });
    expect(aborted).toBe(true);
    expect(audio.released).toBe(true);
  }, 60_000);

  it("a transcription that never answers is abandoned (aborted) before the next one starts", async () => {
    const signals: AbortSignal[] = [];
    const deaf: Transcriber = {
      transcribe: (_pcm, _language, signal) => {
        signals.push(signal);
        return new Promise<string>(() => undefined);
      },
    };
    const segments15 = seekTimeline(FAR_SEEK_AT, 15_000); // a resume, then a suspect 20+ s later
    const clock = new FakeClock();
    const session = new SyncEngine({
      audio: fakeAudioSource(renderTimeline(quiet, segments15), { clock }),
      clock: clock.now,
      transcriber: deaf,
    }).follow(film.cues, { lock: { mediaTimeMs: FAR_SEEK_AT, atMs: 0 }, language: "en" });
    const end = await session.done;
    expect(end.asrCalls).toBeGreaterThanOrEqual(2);
    expect(signals.slice(0, -1).every((s) => s.aborted)).toBe(true);
    expect(signals.every((s) => s.aborted)).toBe(true); // the last one when following ended
  }, 60_000);
});

describe("SyncEngine.follow + ASR: benchmark (LUMIGLOT_BENCH=1)", () => {
  it.runIf(process.env.LUMIGLOT_BENCH === "1").each(Object.keys(FOLLOW_TRANSCRIBERS))(
    "%s transcriber, 10 positions × 3 profiles",
    async (name) => {
      const words = FOLLOW_TRANSCRIBERS[name as keyof typeof FOLLOW_TRANSCRIBERS];
      console.table(await runFollowBench(10, words));
    },
    3_600_000,
  );
});
