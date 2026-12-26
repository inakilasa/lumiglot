import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  formatClock,
  jumpTimeFromParts,
  MAX_MEDIA_MS,
  mediaTime,
  nudgeClock,
  pauseClock,
  STOPPED_CLOCK,
  seekClock,
  startClock,
  syncToLine,
} from "./player-clock";

describe("player clock", () => {
  it("runs with wall time and freezes when paused", () => {
    let clock = startClock(STOPPED_CLOCK, 1000);
    expect(mediaTime(clock, 4000)).toBe(3000);
    clock = pauseClock(clock, 5000);
    expect(mediaTime(clock, 60_000)).toBe(4000);
    clock = startClock(clock, 70_000);
    expect(mediaTime(clock, 71_000)).toBe(5000);
    expect(startClock(clock, 99_999)).toBe(clock);
  });

  it("nudges ±0.5 s and seeks without changing running state", () => {
    const running = startClock(STOPPED_CLOCK, 0);
    expect(mediaTime(nudgeClock(running, 500, 10_000), 10_000)).toBe(10_500);
    expect(mediaTime(nudgeClock(running, -500, 10_000), 11_000)).toBe(10_500);
    const paused = seekClock(STOPPED_CLOCK, 25 * 60_000, 3);
    expect(paused.running).toBe(false);
    expect(mediaTime(paused, 999_999)).toBe(25 * 60_000);
  });

  it("syncs a line's start to now and starts running", () => {
    const clock = syncToLine(STOPPED_CLOCK, 49_174, 1_000_000);
    expect(clock.running).toBe(true);
    expect(mediaTime(clock, 1_000_000)).toBe(49_174);
    expect(mediaTime(clock, 1_002_000)).toBe(51_174);
  });

  it("stays within 0..MAX for any input, never NaN", async () => {
    await fc.assert(
      fc.property(fc.double(), fc.double(), fc.double(), (a, b, c) => {
        const t = mediaTime(nudgeClock(seekClock(startClock(STOPPED_CLOCK, a), b, a), c, a), a);
        return t >= 0 && t <= MAX_MEDIA_MS && !Number.isNaN(t);
      }),
    );
  });

  it("formats times", () => {
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(65_400)).toBe("1:05");
    expect(formatClock(3_725_000)).toBe("1:02:05");
  });

  it.each([
    [{ hours: "", minutes: "65", seconds: "" }, 3_900_000],
    [{ hours: "", minutes: "1", seconds: "05" }, 65_000],
    [{ hours: "1", minutes: "2", seconds: "5" }, 3_725_000],
    [{ hours: "", minutes: "", seconds: "30" }, 30_000],
    [{ hours: "1", minutes: "60", seconds: "" }, null],
    [{ hours: "", minutes: "1", seconds: "60" }, null],
    [{ hours: "", minutes: "1,5", seconds: "" }, null],
    [{ hours: "", minutes: "", seconds: "" }, null],
    [{ hours: "13", minutes: "", seconds: "" }, null],
    [{ hours: "12", minutes: "", seconds: "" }, 43_200_000],
    [{ hours: "0", minutes: "65", seconds: "" }, null],
  ])("jumpTimeFromParts(%j) = %j", (parts, expected) => {
    expect(jumpTimeFromParts(parts)).toBe(expected);
  });
});
