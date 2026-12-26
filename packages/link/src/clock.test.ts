import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { ClockOffset } from "./clock-offset.js";
import { FollowerClock, filmTimeAt, publishReason } from "./film-clock.js";

describe("clock offset", () => {
  it("finds the true offset within ± half the best round trip", async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: -1e9, max: 1e9 }),
        fc.array(fc.tuple(fc.integer({ min: 1, max: 300 }), fc.integer({ min: 1, max: 300 })), {
          minLength: 1,
          maxLength: 10,
        }),
        (offset, delays) => {
          const clock = new ClockOffset();
          let t = 1_000;
          for (const [up, down] of delays) {
            clock.add({
              t0: t,
              t1: t + up + offset,
              t2: t + up + offset + 2,
              t3: t + up + 2 + down,
            });
            t += 1_000;
          }
          const estimate = clock.estimate(t);
          expect(estimate).not.toBeNull();
          if (!estimate) return;
          expect(Math.abs(estimate.offsetMs - offset)).toBeLessThanOrEqual(
            estimate.uncertaintyMs + 1e-6,
          );
        },
      ),
    );
  });

  it("ignores impossible samples and forgets everything on reset", () => {
    const clock = new ClockOffset();
    clock.add({ t0: 10, t1: 5, t2: 4, t3: 20 });
    clock.add({ t0: 10, t1: 5, t2: 6, t3: 9 });
    expect(clock.estimate(30)).toBeNull();
    clock.add({ t0: 10, t1: 100, t2: 100, t3: 20 });
    expect(clock.estimate(30)?.offsetMs).toBe(85);
    clock.reset();
    expect(clock.estimate(30)).toBeNull();
  });

  it("uncertainty grows as the best sample ages (assumed drift)", () => {
    const clock = new ClockOffset();
    clock.add({ t0: 0, t1: 50, t2: 50, t3: 100 });
    const fresh = clock.estimate(100)?.uncertaintyMs ?? 0;
    const old = clock.estimate(3_600_100)?.uncertaintyMs ?? 0;
    expect(fresh).toBe(50);
    expect(old).toBeGreaterThan(fresh + 300);
  });
});

describe("film clock", () => {
  const playing = { positionMs: 10_000, rate: 1, playing: true, at: 1_000 };

  it("extrapolates while playing, holds while paused", () => {
    expect(filmTimeAt(playing, 3_000)).toBe(12_000);
    expect(filmTimeAt({ ...playing, rate: 1.04 }, 2_000)).toBe(11_040);
    expect(filmTimeAt({ ...playing, playing: false }, 9_000)).toBe(10_000);
  });

  it("publishes only on change, drift beyond 200 ms or every 30 s", () => {
    expect(publishReason(null, playing)).toBe("first");
    expect(publishReason(playing, { ...playing, at: 2_000, positionMs: 11_000 })).toBeNull();
    expect(publishReason(playing, { ...playing, at: 2_000, positionMs: 11_300 })).toBe("drift");
    expect(publishReason(playing, { ...playing, at: 2_000, positionMs: 60_000 })).toBe("jump");
    expect(publishReason(playing, { ...playing, playing: false })).toBe("play-state");
    expect(publishReason(playing, { ...playing, rate: 1.04 })).toBe("rate");
    expect(publishReason(playing, { ...playing, at: 31_000, positionMs: 40_000 })).toBe(
      "keep-alive",
    );
  });

  it("glides small corrections at 5 % and never goes backwards", () => {
    const follower = new FollowerClock();
    follower.update(playing, 0, 1_000);
    follower.update({ ...playing, positionMs: 9_600 }, 0, 1_000);
    let last = follower.now(1_000) ?? 0;
    expect(last).toBe(10_000);
    for (let t = 1_100; t <= 12_000; t += 100) {
      const now = follower.now(t) ?? 0;
      expect(now).toBeGreaterThanOrEqual(last);
      last = now;
    }
    expect(follower.now(12_000)).toBe(9_600 + 11_000);
  });

  it("snaps on large errors, pauses and explicit jumps", () => {
    const follower = new FollowerClock();
    expect(follower.now(0)).toBeNull();
    follower.update(playing, 0, 1_000);
    follower.update({ ...playing, positionMs: 50_000 }, 0, 1_000);
    expect(follower.now(1_000)).toBe(50_000);
    follower.update({ ...playing, positionMs: 50_300 }, 0, 1_000, true);
    expect(follower.now(1_000)).toBe(50_300);
    follower.update({ ...playing, positionMs: 50_100, playing: false }, 0, 1_000);
    expect(follower.now(5_000)).toBe(50_100);
  });

  it("uses the offset: source clock = local + offset", () => {
    const follower = new FollowerClock();
    follower.update({ ...playing, at: 1_000_000 }, 999_000, 1_000);
    expect(follower.now(2_000)).toBe(11_000);
  });
});
