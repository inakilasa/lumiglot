import { describe, expect, it } from "vitest";
import { ALIGN_LIMITS, alignEnvelope, envelopeCandidates } from "./align";
import { cueActivity } from "./cue-activity";

/** Irregular dialogue: cue lengths and gaps from a fixed list, 2 minutes long. */
function dialogue() {
  const lengths = [1800, 900, 3200, 1500, 2600, 700, 4100, 1200, 2200, 3000];
  const gaps = [600, 2400, 300, 5200, 900, 1500, 400, 7000, 1100, 2000, 350];
  const cues = [];
  let t = 1_000;
  for (let i = 0; t < 120_000; i++) {
    const length = lengths[i % lengths.length] ?? 1000;
    cues.push({ id: String(i), startMs: t, endMs: t + length, text: "line" });
    t += length + (gaps[(i * 7) % gaps.length] ?? 1000);
  }
  return cues;
}

describe("alignEnvelope", () => {
  const cues = dialogue();

  it("finds where a recording starts in the whole track", () => {
    const heard = cueActivity(cues, 47_300, 77_300, 20); // 30 s "recording" from 47.3 s
    const found = alignEnvelope(heard, cues, { searchFromMs: 0, searchToMs: 90_000 });
    expect(found?.mediaStartMs).toBe(47_300);
    expect(found?.score).toBeCloseTo(1);
    expect(found?.margin).toBeGreaterThan(0.2);
  });

  it("tolerates a blurred, scaled envelope (what a VAD produces)", () => {
    const heard = cueActivity(cues, 20_000, 45_000, 20).map(
      (v, i) => 0.1 + 0.6 * v + 0.05 * Math.sin(i),
    );
    const found = alignEnvelope(heard, cues, { searchFromMs: 0, searchToMs: 90_000 });
    expect(Math.abs((found?.mediaStartMs ?? 0) - 20_000)).toBeLessThanOrEqual(40);
  });

  it("refines to a start between coarse (100 ms) steps", () => {
    const heard = cueActivity(cues, 47_340, 77_340, 20);
    const found = alignEnvelope(heard, cues, { searchFromMs: 0, searchToMs: 90_000 });
    expect(found?.mediaStartMs).toBe(47_340);
  });

  it("refuses inverted, non-finite or oversized searches and recordings", () => {
    const heard = cueActivity(cues, 47_300, 67_300, 20);
    const align = (from: number, to: number, recording = heard) =>
      alignEnvelope(recording, cues, { searchFromMs: from, searchToMs: to });
    expect(align(60_000, 10_000)).toBeUndefined();
    expect(align(0, Number.POSITIVE_INFINITY)).toBeUndefined();
    expect(align(0, ALIGN_LIMITS.maxSearchMs + 1)).toBeUndefined();
    const longest = ALIGN_LIMITS.maxActivityMs / 20;
    const speechy = (frames: number) =>
      Float32Array.from({ length: frames }, (_, i) => (i % 150 < 90 ? 1 : 0));
    expect(align(0, 60_000, speechy(longest + 1))).toBeUndefined();
    expect(align(0, 60_000, speechy(longest))).toBeDefined();
    expect(
      alignEnvelope(heard, cues, { searchFromMs: 0, searchToMs: 60_000, frameMs: 0 }),
    ).toBeUndefined();
  });

  it("searches only the given range", () => {
    const heard = cueActivity(cues, 47_300, 67_300, 20);
    const found = alignEnvelope(heard, cues, { searchFromMs: 46_000, searchToMs: 49_000 });
    expect(found?.mediaStartMs).toBe(47_300);
  });

  it("gives up on a recording with (almost) no speech", () => {
    const silence = new Float32Array(1_000);
    expect(alignEnvelope(silence, cues, { searchFromMs: 0, searchToMs: 60_000 })).toBeUndefined();
  });

  it("gives up when the subtitles have no cues in range", () => {
    const heard = cueActivity(cues, 47_300, 67_300, 20);
    expect(alignEnvelope(heard, [], { searchFromMs: 0, searchToMs: 60_000 })).toBeUndefined();
  });
});

describe("envelopeCandidates", () => {
  const cues = dialogue();
  const heard = cueActivity(cues, 47_340, 67_340, 20);
  const search = { searchFromMs: 0, searchToMs: 90_000 };

  it("puts alignEnvelope's answer first, with the same margin", () => {
    const found = envelopeCandidates(heard, cues, { ...search, count: 4, distanceMs: 15_000 });
    const single = alignEnvelope(heard, cues, search);
    expect(found?.candidates[0]?.mediaStartMs).toBe(single?.mediaStartMs);
    expect(found?.candidates[0]?.score).toBeCloseTo(single?.score ?? 0);
    expect(found?.margin).toBeCloseTo(single?.margin ?? 0);
  });

  it("returns refined rivals, best first and more than distanceMs apart", () => {
    const found = envelopeCandidates(heard, cues, { ...search, count: 4, distanceMs: 15_000 });
    const starts = found?.candidates.map((c) => c.mediaStartMs) ?? [];
    expect(starts.length).toBeGreaterThan(1);
    expect(starts.length).toBeLessThanOrEqual(4);
    for (const [i, a] of starts.entries())
      for (const b of starts.slice(i + 1)) expect(Math.abs(a - b)).toBeGreaterThan(15_000);
    const coarse = found?.candidates.map((c) => c.coarseScore) ?? [];
    expect(coarse).toEqual([...coarse].sort((a, b) => b - a));
  });

  it("gives up like alignEnvelope, and on a bad count or distance", () => {
    const silence = new Float32Array(1_000);
    const opts = { ...search, count: 3, distanceMs: 15_000 };
    expect(envelopeCandidates(silence, cues, opts)).toBeUndefined();
    expect(envelopeCandidates(heard, cues, { ...opts, count: 0 })).toBeUndefined();
    expect(envelopeCandidates(heard, cues, { ...opts, distanceMs: Number.NaN })).toBeUndefined();
  });
});
