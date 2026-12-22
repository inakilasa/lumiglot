import { describe, expect, it } from "vitest";
import { DEFAULT_TEXT_RULE, TextEvidence } from "./text-evidence";
import type { TextCandidate } from "./text-search";

const at = (mediaEndMs: number, bits: number, words = 5): TextCandidate => ({
  mediaEndMs,
  bits,
  matches: Array.from({ length: words }, (_, i) => ({ word: `w${mediaEndMs}-${i}`, cue: 0 })),
});
const rule = DEFAULT_TEXT_RULE;

describe("TextEvidence", () => {
  it("adds windows that agree on the film offset (the film played on)", () => {
    const e = new TextEvidence();
    e.add([at(100_000, 12), at(900_000, 10)], 5_000);
    expect(e.decide(rule).lock).toBe(false);
    e.add([at(104_200, 12), at(400_000, 9)], 9_000); // same offset ±200 ms
    const d = e.decide(rule);
    expect(d.best?.offsetMs).toBeGreaterThan(95_000 - 300);
    expect(d.best?.offsetMs).toBeLessThan(95_000 + 300);
    expect(d.best?.windows).toBe(2);
    expect(d).toMatchObject({ lock: true, reason: "chosen" });
  });

  it("a line said at two places never locks until another window splits them", () => {
    const e = new TextEvidence();
    e.add([at(100_000, 30), at(2_000_000, 30)], 5_000);
    expect(e.decide(rule)).toMatchObject({ lock: false, reason: "low-margin", marginBits: 0 });
    e.add([at(2_004_000, 15)], 9_000);
    expect(e.decide(rule)).toMatchObject({ lock: true });
    expect(e.decide(rule).best?.offsetMs).toBeCloseTo(1_995_000, -3);
  });

  it("one window never locks; near a rejected position a third one is needed", () => {
    const e = new TextEvidence();
    e.add([at(100_000, 40)], 5_000);
    expect(e.decide(rule).reason).toBe("more-windows");
    e.add([at(104_000, 20)], 9_000);
    expect(e.decide(rule).lock).toBe(true);
    expect(e.decide(rule, true).reason).toBe("more-windows");
    e.add([at(108_000, 20)], 13_000);
    expect(e.decide(rule, true).lock).toBe(true);
  });

  it("few words or little evidence keep listening", () => {
    const e = new TextEvidence();
    expect(e.decide(rule).reason).toBe("few-words");
    e.add([at(100_000, 40, 2)], 5_000);
    expect(e.decide(rule).reason).toBe("few-words");
    const low = new TextEvidence();
    low.add([at(100_000, rule.minBits - 1)], 5_000);
    expect(low.decide(rule).reason).toBe("low-score");
  });

  it("a better candidate of the same window replaces its own, never adds to it", () => {
    const e = new TextEvidence();
    e.add([at(100_000, 10, 3), at(101_000, 14, 2)], 5_000);
    expect(e.ranked(1)[0]).toMatchObject({ bits: 14, windows: 1, words: 2 });
    expect(e.ranked(1)[0]?.offsetMs).toBe(96_000);
  });

  it("places a few seconds apart are one scene, not rivals", () => {
    const e = new TextEvidence();
    e.add([at(100_000, 30), at(102_000, 25)], 5_000);
    expect(e.leader().marginBits).toBe(30);
  });

  it("keeps a bounded number of places", () => {
    const e = new TextEvidence();
    for (let w = 0; w < 50; w++)
      e.add(
        Array.from({ length: 8 }, (_, k) => at(w * 1e6 + k * 1e4, 1)),
        w * 4_000,
      );
    expect(e.ranked().length).toBeLessThanOrEqual(64);
  });
});
