import type { Cue } from "@lumiglot/core";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  activeCueIndex,
  applyTimeMap,
  fpsTimeMap,
  lastStartedCueIndex,
  mapTime,
  offsetTimeMap,
  timeMapFromPoints,
  visibleLines,
} from "./timing";

const cue = (startMs: number, endMs: number, id = "x"): Cue => ({ id, startMs, endMs, text: id });

const sortedCues = fc
  .array(fc.record({ start: fc.nat(1_000_000), length: fc.nat(10_000) }), { maxLength: 200 })
  .map((drafts) =>
    drafts
      .sort((a, b) => a.start - b.start)
      .map((d, i) => cue(d.start, d.start + d.length, String(i + 1))),
  );

const linearLastStarted = (cues: readonly Cue[], t: number) =>
  cues.reduce((found, c, i) => (c.startMs <= t ? i : found), -1);

describe("time maps", () => {
  it("offsets", () => {
    expect(applyTimeMap([cue(1000, 2000)], offsetTimeMap(-500))).toEqual([cue(500, 1500)]);
  });

  it("drops cues that end before zero and clamps starts", () => {
    const shifted = applyTimeMap([cue(100, 200, "a"), cue(400, 900, "b")], offsetTimeMap(-500));
    expect(shifted).toEqual([cue(0, 400, "b")]);
  });

  it("converts 23.976 → 25 fps (PAL speed-up) and back", () => {
    const hourMs = 3_600_000;
    expect(mapTime(hourMs, fpsTimeMap(23.976, 25))).toBe(3_452_544);
    expect(mapTime(3_452_544, fpsTimeMap(25, 23.976))).toBe(hourMs);
  });

  it("rejects invalid frame rates and offsets", () => {
    expect(() => fpsTimeMap(0, 25)).toThrow(RangeError);
    expect(() => fpsTimeMap(Number.POSITIVE_INFINITY, 25)).toThrow(RangeError);
    expect(() => offsetTimeMap(Number.NaN)).toThrow(RangeError);
  });

  it("never produces -0", () => {
    expect(Object.is(mapTime(0, offsetTimeMap(-0.4)), 0)).toBe(true);
  });

  it("fits offset + drift from two sync points", () => {
    const map = timeMapFromPoints(
      { sourceMs: 10_000, targetMs: 12_000 },
      { sourceMs: 110_000, targetMs: 108_000 },
    );
    expect(mapTime(10_000, map)).toBe(12_000);
    expect(mapTime(110_000, map)).toBe(108_000);
    expect(map.scale).toBeCloseTo(0.96);
  });

  it("rejects degenerate sync points", () => {
    const p = { sourceMs: 1000, targetMs: 1000 };
    expect(() => timeMapFromPoints(p, p)).toThrow(RangeError);
    expect(() => timeMapFromPoints(p, { sourceMs: 2000, targetMs: 500 })).toThrow(RangeError);
  });

  it("offset then inverse offset is the identity (property)", async () => {
    await fc.assert(
      fc.property(sortedCues, fc.integer({ min: 0, max: 100_000 }), (cues, offset) => {
        const back = applyTimeMap(
          applyTimeMap(cues, offsetTimeMap(offset)),
          offsetTimeMap(-offset),
        );
        expect(back).toEqual(cues);
      }),
    );
  });

  it("fps conversion round-trips within 1 ms and keeps order (property)", async () => {
    await fc.assert(
      fc.property(
        sortedCues,
        fc.constantFrom(23.976, 24, 25, 29.97, 30),
        fc.constantFrom(23.976, 24, 25),
        (cues, from, to) => {
          const converted = applyTimeMap(cues, fpsTimeMap(from, to));
          const starts = converted.map((c) => c.startMs);
          expect(starts).toEqual([...starts].sort((a, b) => a - b));
          const back = applyTimeMap(converted, fpsTimeMap(to, from)).map((c) => c.startMs);
          const errors = back.map((ms, i) => Math.abs(ms - (cues[i]?.startMs ?? Number.NaN)));
          expect(Math.max(0, ...errors)).toBeLessThanOrEqual(1);
        },
      ),
    );
  });
});

describe("cue lookup", () => {
  const cues = [cue(1000, 2000, "1"), cue(3000, 4000, "2"), cue(3500, 3600, "3")];

  it.each([
    [0, -1, -1],
    [1000, 0, 0],
    [2000, 0, 0],
    [2500, 0, -1],
    [3550, 2, 2],
    [3800, 2, -1],
    [99_999, 2, -1],
  ])("at %i ms: last started %i, active %i", (t, last, active) => {
    expect(lastStartedCueIndex(cues, t)).toBe(last);
    expect(activeCueIndex(cues, t)).toBe(active);
  });

  it("handles an empty track", () => {
    expect(activeCueIndex([], 5)).toBe(-1);
  });

  it("matches a linear scan (property)", async () => {
    await fc.assert(
      fc.property(sortedCues, fc.integer({ min: -10, max: 1_020_000 }), (list, t) => {
        expect(lastStartedCueIndex(list, t)).toBe(linearLastStarted(list, t));
      }),
    );
  });

  it("reads O(log n) cues", () => {
    const n = 10_000;
    const list = Array.from({ length: n }, (_, i) => cue(i * 10, i * 10 + 5));
    let reads = 0;
    const counted = new Proxy(list, {
      get(target, key, receiver) {
        if (typeof key === "string" && /^\d+$/.test(key)) reads++;
        return Reflect.get(target, key, receiver);
      },
    });
    for (const t of [0, 12_345, 99_995, 50_000]) {
      reads = 0;
      activeCueIndex(counted, t);
      expect(reads).toBeLessThanOrEqual(Math.ceil(Math.log2(n)) + 2);
    }
  });
});

describe("visibleLines", () => {
  const cues = [cue(1000, 2000, "a"), cue(3000, 4000, "b"), cue(5000, 6000, "c")];

  it("shows nothing before the first line", () => {
    expect(visibleLines(cues, 500)).toEqual({ previous: -1, current: -1 });
  });

  it("shows the first line alone", () => {
    expect(visibleLines(cues, 1500)).toEqual({ previous: -1, current: 0 });
  });

  it("shows the current line with the one before it", () => {
    expect(visibleLines(cues, 5000)).toEqual({ previous: 1, current: 2 });
  });

  it("keeps the line that just ended during a silence", () => {
    expect(visibleLines(cues, 2500)).toEqual({ previous: 0, current: -1 });
    expect(visibleLines(cues, 9000)).toEqual({ previous: 2, current: -1 });
  });

  it("handles no cues", () => {
    expect(visibleLines([], 1000)).toEqual({ previous: -1, current: -1 });
  });
});
