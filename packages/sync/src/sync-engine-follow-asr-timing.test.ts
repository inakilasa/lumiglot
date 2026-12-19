import { describe, expect, it } from "vitest";
import type { Transcriber } from "./engine-types";
import type { FollowEvent, FollowOptions } from "./follow-types";
import { SyncEngine } from "./sync-engine";
import {
  CLIPS,
  type ClipSpec,
  type FakeAudioSource,
  FakeClock,
  FOLLOW_TRANSCRIBERS,
  fakeAudioSource,
  fakeTranscriber,
  film,
  followTimeline,
  renderTimeline,
  type Segment,
  spokenText,
  timelineAnswer,
} from "./testing";

// M5-T4e: transcriptions that answer late (moot, abandoned), hang, or decide in two windows.

const quiet = CLIPS[0] as ClipSpec;
const CHUNK_MS = 250; // fakeAudioSource's default 4 000 samples at 16 kHz

/** Follows `segments` with a paced mic (a macrotask per chunk) so a transcriber can answer late. */
async function follow(
  segments: Segment[],
  lockErrorMs: number,
  transcriber: (audio: FakeAudioSource, pcm: Float32Array) => Transcriber,
  options: Partial<FollowOptions> = {},
) {
  const first = segments[0] as { play: number };
  const clock = new FakeClock();
  const pcm = renderTimeline(quiet, segments);
  const audio = fakeAudioSource(pcm, { clock, paced: true });
  const events: FollowEvent[] = [];
  const session = new SyncEngine({ audio, clock: clock.now, transcriber: transcriber(audio, pcm) });
  const end = await session.follow(film.cues, {
    lock: { mediaTimeMs: first.play + lockErrorMs, atMs: 0 },
    language: "en",
    onEvent: (e) => events.push(e),
    ...options,
  }).done;
  return { end, events };
}

/** Resolves once the mic has handed out `ms` more audio (or it stopped). */
function afterAudio(audio: FakeAudioSource, ms: number): Promise<void> {
  const until = audio.pulled + ms / CHUNK_MS;
  return new Promise((resolve) => {
    const poll = () => (audio.pulled >= until || audio.released ? resolve() : setTimeout(poll, 0));
    poll();
  });
}

/** Answers call `late` (0-based) with `text` after `delayMs` of audio; the others at once with "". */
function lateAt(late: number, delayMs: number, text: (pcm: Float32Array) => Promise<string>) {
  return (audio: FakeAudioSource, pcm: Float32Array): Transcriber => {
    let calls = 0;
    const words = fakeTranscriber(pcm, 0, () => "");
    return {
      async transcribe(window, language, signal) {
        if (calls++ !== late) return words.transcribe(window, language, signal);
        await afterAudio(audio, delayMs);
        return text(window);
      },
    };
  };
}

describe("SyncEngine.follow + ASR: answers that come late", () => {
  const playing = (startMs: number, ms = 130_000): Segment[] => [{ play: startMs, ms }];

  it("an answer after the clock moved is reported moot and moves nothing", async () => {
    const segments = playing(216_377);
    // The suspect question of the first mismatch answers after the envelope relocated (30 s on).
    const perfect = (pcm: Float32Array) =>
      fakeTranscriber(pcm, 0, timelineAnswer(segments, FOLLOW_TRANSCRIBERS.perfect));
    const { end, events } = await follow(segments, -20_000, (audio, pcm) =>
      lateAt(0, 35_000, (w) => perfect(pcm).transcribe(w, "en", new AbortController().signal))(
        audio,
        pcm,
      ),
    );
    const asr = events.find((e) => e.kind === "asr");
    expect(asr).toMatchObject({ check: "suspect", verdict: "other", moot: true });
    expect(
      events.filter((e) => e.kind === "relocated").map((e) => e.kind === "relocated" && e.via),
    ).toEqual(["envelope"]);
    expect(end.relocations).toBe(1);
  }, 120_000);

  it("an abandoned question's late answer is ignored (and counted as a failure)", async () => {
    // Lock 3 min off: a mismatch (and a suspect question) every re-check.
    const { end, events } = await follow(
      playing(559_131, 400_000),
      180_000,
      lateAt(0, 200_000, async () => "the words"),
    );
    expect(end.asrCalls).toBeGreaterThanOrEqual(2);
    expect(end.asrErrors).toBe(1);
    expect(events.filter((e) => e.kind === "asr")).toHaveLength(end.asrCalls - 1);
  }, 120_000);

  it("a transcriber that never answers stops being asked once 3 calls were abandoned", async () => {
    const signals: AbortSignal[] = [];
    const deaf = (): Transcriber => ({
      transcribe: (_pcm, _language, signal) => {
        signals.push(signal);
        return new Promise<string>(() => undefined);
      },
    });
    // No search on `lost` (M5-T4f): it would relocate, and the mismatches asking ASR would stop.
    const { end } = await follow(playing(559_131, 400_000), 180_000, deaf, { relocateRangeMs: 0 });
    expect(end).toMatchObject({ asrCalls: 3, asrErrors: 3 });
    expect(signals.every((s) => s.aborted)).toBe(true); // abandoned ones, then the last at the end
  }, 120_000);
});

describe("SyncEngine.follow + ASR: suspect decisions", () => {
  const playing = (startMs: number): Segment[] => [{ play: startMs, ms: 130_000 }];

  it("a weak suspect pick relocates only once the disjoint window before agrees", async () => {
    // Degraded words at this position score 0.79 on the last 8 s: weak, so the 8 s before are asked.
    const trial = await followTimeline(
      quiet,
      playing(559_131),
      -20_000,
      {},
      FOLLOW_TRANSCRIBERS.degraded,
    );
    const decisions = trial.events.filter((e) => e.kind === "asr" || e.kind === "relocated");
    expect(decisions.map((e) => e.kind)).toEqual(["asr", "asr", "relocated"]);
    expect(decisions[0]).toMatchObject({ check: "suspect", verdict: "other" });
    expect(decisions[0]?.kind === "asr" && decisions[0].score).toBeLessThan(0.8);
    expect(decisions[1]).toMatchObject({ check: "suspect", verdict: "other" });
    expect(decisions[2]).toMatchObject({ via: "asr" });
    expect(decisions[2]?.heardMs).toBe(decisions[1]?.heardMs);
    expect(Math.abs(trial.errorMs)).toBeLessThanOrEqual(250);
  }, 60_000);

  it("words that fit the lock strongly drop the suspect: no relocation, no `lost`", async () => {
    const lockErrorMs = -20_000; // the clock is 20 s behind: "the lock" is film time − 20 s
    const atLock = (from: number, to: number) =>
      spokenText(film, from + lockErrorMs, to + lockErrorMs);
    const trial = await followTimeline(quiet, playing(216_377), lockErrorMs, {}, atLock);
    const verdicts = trial.events.filter((e) => e.kind === "asr");
    expect(verdicts[0]).toMatchObject({ check: "suspect", verdict: "clock", moot: false });
    expect(trial.events.some((e) => e.kind === "relocated" && e.via === "asr")).toBe(false);
    expect(trial.events.some((e) => e.kind === "lost")).toBe(false);
  }, 60_000);
});
