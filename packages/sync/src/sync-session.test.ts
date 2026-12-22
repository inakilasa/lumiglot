import { describe, expect, it, vi } from "vitest";
import { SyncEngine } from "./sync-engine";
import {
  IdleStop,
  listenIntervals,
  NORMAL_INTERVALS,
  runSyncSession,
  SAVER_INTERVALS,
  type SyncSessionEvent,
} from "./sync-session";
import { CLIPS, type ClipSpec, FakeClock, fakeAudioSource, film, renderTrial } from "./testing";

// M5-T5: the UI-facing session (locate, then follow) on a fake mic.

const run = (
  engine: SyncEngine,
  signal = new AbortController().signal,
  locateBudgetMs = 90_000,
) => {
  const events: SyncSessionEvent[] = [];
  const done = runSyncSession({
    engine,
    cues: film.cues,
    language: "en",
    signal,
    locateBudgetMs,
    onEvent: (e) => events.push(e),
  });
  return { events, done };
};

describe("listenIntervals", () => {
  it("battery saver re-checks less often, with non-overlapping windows", () => {
    expect(listenIntervals(false)).toBe(NORMAL_INTERVALS);
    expect(listenIntervals(true)).toBe(SAVER_INTERVALS);
    expect(SAVER_INTERVALS.checkEveryMs).toBeGreaterThan(NORMAL_INTERVALS.checkEveryMs);
    expect(SAVER_INTERVALS.checkEveryMs).toBeGreaterThanOrEqual(SAVER_INTERVALS.windowMs);
    expect(SAVER_INTERVALS.pauseCheckEveryMs).toBeGreaterThan(NORMAL_INTERVALS.pauseCheckEveryMs);
  });
});

describe("runSyncSession", () => {
  const trial = { clip: CLIPS[0] as ClipSpec, startMs: 45_000, durationMs: 130_000 };

  it("locks on the film, hands its time to the clock, follows to the end and releases the mic", async () => {
    const clock = new FakeClock();
    const source = fakeAudioSource(renderTrial(trial), { clock });
    const engine = new SyncEngine({ audio: source, clock: clock.now });
    const { events, done } = run(engine);
    expect(await done).toBe("audio-ended");
    const kinds = events.map((e) => e.kind);
    expect(kinds.slice(0, 3)).toEqual(["locating", "locked", "clock"]);
    expect(kinds.at(-1)).toBe("stopped");
    const locked = events.find((e) => e.kind === "locked");
    expect(locked?.kind === "locked" && Math.abs(locked.mediaTimeMs - 45_000)).toBeLessThan(60_000);
    expect(source.released).toBe(true);
  }, 60_000);

  it("gives up on silence with not-found", async () => {
    const clock = new FakeClock();
    const source = fakeAudioSource(new Float32Array(16_000), { loop: true, clock });
    const engine = new SyncEngine({ audio: source, clock: clock.now });
    const { events, done } = run(engine, undefined, 20_000);
    expect(await done).toBe("not-found");
    expect(events.map((e) => e.kind)).toEqual(["locating", "stopped"]);
    await new Promise((r) => setTimeout(r, 1));
    expect(source.released).toBe(true);
  });

  it("stop (abort) ends with `aborted` and releases the mic", async () => {
    const source = fakeAudioSource(new Float32Array(16_000), { loop: true, paced: true });
    const engine = new SyncEngine({ audio: source });
    const controller = new AbortController();
    const { events, done } = run(engine, controller.signal);
    await new Promise((r) => setTimeout(r, 5));
    controller.abort();
    expect(await done).toBe("aborted");
    expect(events.at(-1)).toEqual({ kind: "stopped", reason: "aborted" });
    await new Promise((r) => setTimeout(r, 1));
    expect(source.released).toBe(true);
  });

  it("a failing microphone is reported as `error`, with the error", async () => {
    const denied = new Error("denied");
    const engine = new SyncEngine({
      audio: {
        sampleRate: 16_000,
        // biome-ignore lint/correctness/useYield: the mic fails before any audio
        async *stream() {
          throw denied;
        },
      },
    });
    const { events, done } = run(engine);
    expect(await done).toBe("error");
    expect(events.at(-1)).toEqual({ kind: "stopped", reason: "error", error: denied });
  });
});

describe("IdleStop", () => {
  it("fires after the delay, unless cancelled by a resume", () => {
    vi.useFakeTimers();
    try {
      const stop = vi.fn();
      const idle = new IdleStop(1_000, stop);
      idle.start();
      vi.advanceTimersByTime(999);
      idle.cancel();
      vi.advanceTimersByTime(5_000);
      expect(stop).not.toHaveBeenCalled();
      idle.start();
      vi.advanceTimersByTime(1_000);
      expect(stop).toHaveBeenCalledOnce();
      expect(idle.fired).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("runSyncSession after 'Identify again' (M7b-T5)", () => {
  it("hands the rejected position to locate: a normal-margin lock there waits for more", async () => {
    const trial = { clip: CLIPS[0] as ClipSpec, startMs: 387_754, durationMs: 130_000 };
    const clock = new FakeClock();
    const engine = new SyncEngine({
      audio: fakeAudioSource(renderTrial(trial), { clock }),
      clock: clock.now,
    });
    const heard: number[] = [];
    await runSyncSession({
      engine,
      cues: film.cues,
      language: "en",
      signal: new AbortController().signal,
      onEvent: () => undefined,
      rejected: { mediaTimeMs: trial.startMs, atMs: clock.now() },
      probe: (e) => {
        if (e.kind === "result") heard.push(e.result.heardMs);
      },
    });
    expect(heard).toHaveLength(1);
    expect(heard[0]).toBeGreaterThan(30_000); // without the rejection: 30 s
  }, 60_000);
});
