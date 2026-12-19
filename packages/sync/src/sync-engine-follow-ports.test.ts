import { describe, expect, it } from "vitest";
import { SyncEngine } from "./sync-engine";
import {
  CLIPS,
  type ClipSpec,
  FakeClock,
  fakeAudioSource,
  film,
  followTimeline,
  pausePoints,
  pauseTimeline,
  renderTimeline,
} from "./testing";

// M5-T4b: the FollowSession API, cancel and misbehaving ports (fake mic, fake clock).

const lock = { mediaTimeMs: 100_000, atMs: 0 };

describe("SyncEngine.follow: the media clock", () => {
  it("before any audio, runs from the lock on the wall clock", () => {
    const clock = new FakeClock();
    const audio = fakeAudioSource(new Float32Array(0));
    const session = new SyncEngine({ audio, clock: clock.now }).follow(film.cues, { lock });
    clock.ms = 2_500;
    expect(session.mediaTimeMs()).toBe(102_500);
    expect(session.paused).toBe(false);
  });

  it("between chunks, extrapolates from the last chunk with the wall clock", async () => {
    const clock = new FakeClock();
    const audio = fakeAudioSource(new Float32Array(16_000), { clock });
    const session = new SyncEngine({ audio, clock: clock.now }).follow(film.cues, { lock });
    const end = await session.done;
    expect(end).toMatchObject({ reason: "ended", heardMs: 1_000, mediaTimeMs: 101_000 });
    clock.ms += 400;
    expect(session.mediaTimeMs()).toBe(101_400);
  });

  it("while paused, the clock stands still", async () => {
    const clip = CLIPS[0] as ClipSpec;
    const atMs = pausePoints(1).gap[0] ?? 0;
    const clock = new FakeClock();
    const audio = fakeAudioSource(renderTimeline(clip, pauseTimeline(atMs).slice(0, 2)), { clock });
    const engine = new SyncEngine({ audio, clock: clock.now });
    const seen: number[] = [];
    const session = engine.follow(film.cues, {
      lock: { mediaTimeMs: atMs - 50_000, atMs: 0 },
      onEvent: (e) => {
        if (e.kind === "paused") seen.push(session.mediaTimeMs(), e.mediaTimeMs);
      },
    });
    const end = await session.done;
    expect(end.pauses).toBe(1);
    expect(session.paused).toBe(true);
    clock.ms += 10_000;
    expect(session.mediaTimeMs()).toBe(end.mediaTimeMs);
    expect(seen[0]).toBe(seen[1]);
    expect(end.mediaTimeMs).toBeLessThanOrEqual(atMs + 300);
  }, 60_000);
});

describe("SyncEngine.follow: stop and misbehaving ports", () => {
  it("abort resolves `stopped`, aborts the mic's signal and releases it", async () => {
    const controller = new AbortController();
    const source = fakeAudioSource(new Float32Array(16_000), { loop: true, paced: true });
    const session = new SyncEngine({ audio: source }).follow(film.cues, {
      lock,
      signal: controller.signal,
    });
    while (source.pulled < 3) await new Promise((r) => setTimeout(r, 1));
    controller.abort();
    await expect(session.done).resolves.toMatchObject({ reason: "stopped" });
    expect(source.signal?.aborted).toBe(true);
    await new Promise((r) => setTimeout(r, 1));
    const pulled = source.pulled;
    expect(source.released).toBe(true);
    await new Promise((r) => setTimeout(r, 5));
    expect(source.pulled).toBe(pulled);
  });

  it("an already aborted signal never touches the mic", async () => {
    const source = fakeAudioSource(new Float32Array(16_000));
    const session = new SyncEngine({ audio: source }).follow(film.cues, {
      lock,
      signal: AbortSignal.abort(),
    });
    await expect(session.done).resolves.toMatchObject({ reason: "stopped", heardMs: 0 });
    expect(source.pulled).toBe(0);
  });

  it("the end of the audio resolves `ended` and releases the mic", async () => {
    const source = fakeAudioSource(new Float32Array(16_000));
    const session = new SyncEngine({ audio: source }).follow(film.cues, { lock });
    await expect(session.done).resolves.toMatchObject({ reason: "ended", heardMs: 1_000 });
    expect(source.signal?.aborted).toBe(true);
    expect(source.released).toBe(true);
  });

  it("a failing mic rejects `done` and its signal aborts", async () => {
    let signal: AbortSignal | undefined;
    let released = false;
    const audio = {
      sampleRate: 16_000,
      async *stream(s: AbortSignal): AsyncGenerator<Float32Array> {
        signal = s;
        try {
          yield new Float32Array(160);
          throw new Error("mic unplugged");
        } finally {
          released = true;
        }
      },
    };
    const session = new SyncEngine({ audio }).follow(film.cues, { lock });
    await expect(session.done).rejects.toThrow("mic unplugged");
    expect(signal?.aborted).toBe(true);
    expect(released).toBe(true);
  });

  it("a throwing onEvent listener does not stop following", async () => {
    const clip = CLIPS[1] as ClipSpec;
    const trial = await followTimeline(clip, [{ play: 400_000, ms: 100_000 }], 900, {
      onEvent: () => {
        throw new Error("listener bug");
      },
    });
    expect(trial.end).toMatchObject({ reason: "ended", corrections: 1 });
  }, 60_000);

  it.each([
    ["re-checks closer than their window", { checkEveryMs: 20_000 }],
    ["a window too short", { windowMs: 5_000, checkEveryMs: 30_000 }],
    ["a cadence over 10 min", { checkEveryMs: 700_000 }],
    ["a negative dead-band", { deadBandMs: -1 }],
    ["a NaN lock", { lock: { mediaTimeMs: Number.NaN, atMs: 0 } }],
    ["a window shorter than verify's minimum", { windowMs: 20_000 }],
    ["verify drift wider than its context", { verify: { maxDriftMs: 50_000 } }],
    ["a pause threshold above 1", { pause: { speechThreshold: 2 } }],
    [
      "pause checks sparser than their window",
      { pauseCheckEveryMs: 15_000, pauseWindowMs: 10_000 },
    ],
    ["a dead-band wider than the drift band", { deadBandMs: 2_000 }],
    ["a resume drift over a minute", { resumeDriftMs: 120_000 }],
    ["an ASR window under 2 s", { asrWindowMs: 1_000 }],
    ["an ASR window over 15 s", { asrWindowMs: 20_000 }],
    ["a negative search range", { relocateRangeMs: -1 }],
    ["a search range over an hour", { relocateRangeMs: 4_000_000 }],
    ["a search budget too short to lock", { relocateBudgetMs: 20_000 }],
    ["a search budget over 10 min", { relocateBudgetMs: 700_000 }],
  ])("rejects %s synchronously", (_, options) => {
    const engine = new SyncEngine({ audio: fakeAudioSource(new Float32Array(0)) });
    expect(() => engine.follow(film.cues, { lock, ...options })).toThrow(RangeError);
  });

  it("rejects an empty subtitle track", () => {
    const engine = new SyncEngine({ audio: fakeAudioSource(new Float32Array(0)) });
    expect(() => engine.follow([], { lock })).toThrow(RangeError);
  });
});
