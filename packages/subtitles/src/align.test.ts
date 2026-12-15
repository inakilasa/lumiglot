import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Cue } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import { alignTracks } from "./align";
import { estimateOffset } from "./align-offset";
import { parseSubtitles } from "./parse";

const dir = join(import.meta.dirname, "..", "fixtures", "bilingual");
const read = (file: string) => readFileSync(join(dir, file), "utf8");
const ids = (cues: readonly Cue[]) => cues.map((c) => c.id);
const key = (primary: readonly string[], secondary: readonly string[]) =>
  `${primary.join(",")}|${secondary.join(",")}`;

function accuracy(name: string): { accuracy: number; offsetMs: number } {
  const en = parseSubtitles(read(`${name}.en.srt`)).cues;
  const es = parseSubtitles(read(`${name}.es.srt`)).cues;
  const expected = (JSON.parse(read(`${name}.expected.json`)) as { pairs: [string[], string[]][] })
    .pairs;
  const { pairs, offsetMs } = alignTracks(en, es);
  const found = new Set(pairs.map((p) => key(ids(p.primary), ids(p.secondary))));
  const correct = expected.filter(([p, s]) => found.has(key(p, s))).length;
  return { accuracy: correct / expected.length, offsetMs };
}

describe("bilingual alignment on fixture pairs", () => {
  it.each([
    ["01-jitter", 0],
    ["02-resegmented", 0],
    ["03-offset-extras", -2400],
  ])("%s: ≥ 90% correct pairs", (name, offset) => {
    const result = accuracy(name);
    expect(result.accuracy).toBeGreaterThanOrEqual(0.9);
    expect(Math.abs(result.offsetMs - offset)).toBeLessThanOrEqual(250);
  });
});

const cue = (id: string, startMs: number, endMs: number): Cue => ({ id, startMs, endMs, text: id });

describe("alignTracks", () => {
  it("pairs identical tracks one to one with full confidence", () => {
    const track = [cue("1", 0, 1000), cue("2", 2000, 3000)];
    const { pairs } = alignTracks(track, track);
    expect(pairs.map((p) => [ids(p.primary), ids(p.secondary), p.confidence])).toEqual([
      [["1"], ["1"], 1],
      [["2"], ["2"], 1],
    ]);
  });

  it("groups a split cue (1:2) and a merged one (2:1)", () => {
    const a = [cue("a1", 0, 4000), cue("a2", 5000, 6000), cue("a3", 6100, 7000)];
    const b = [cue("b1", 0, 1950), cue("b2", 2050, 4000), cue("b3", 5000, 7000)];
    const { pairs } = alignTracks(a, b, { offsetMs: 0 });
    expect(pairs.map((p) => [ids(p.primary), ids(p.secondary)])).toEqual([
      [["a1"], ["b1", "b2"]],
      [["a2", "a3"], ["b3"]],
    ]);
  });

  it("leaves cues without a counterpart unmatched", () => {
    const a = [cue("a1", 0, 1000), cue("a2", 10_000, 11_000)];
    const b = [cue("b1", 0, 1000), cue("b2", 30_000, 31_000)];
    const { pairs } = alignTracks(a, b, { offsetMs: 0 });
    expect(pairs.map((p) => [ids(p.primary), ids(p.secondary), p.confidence])).toEqual([
      [["a1"], ["b1"], 1],
      [["a2"], [], 0],
      [[], ["b2"], 0],
    ]);
  });

  it("skips trailing secondary cues instead of merging them into the last match", () => {
    const a = [cue("a1", 0, 3000)];
    const b = [cue("b1", 0, 3000), cue("credits", 4500, 7000)];
    const { pairs } = alignTracks(a, b, { offsetMs: 0 });
    expect(pairs.map((p) => [ids(p.primary), ids(p.secondary)])).toEqual([
      [["a1"], ["b1"]],
      [[], ["credits"]],
    ]);
  });

  it("handles empty tracks", () => {
    expect(alignTracks([], []).pairs).toEqual([]);
    expect(alignTracks([cue("a", 0, 1)], []).pairs).toHaveLength(1);
    expect(alignTracks([], [cue("b", 0, 1)]).pairs).toHaveLength(1);
  });

  it("stays fast on 10 000-cue tracks", () => {
    const make = (shift: number) =>
      Array.from({ length: 10_000 }, (_, i) =>
        cue(String(i), i * 3000 + shift, i * 3000 + 2000 + shift),
      );
    const started = performance.now();
    const { pairs, offsetMs } = alignTracks(make(0), make(1500));
    expect(performance.now() - started).toBeLessThan(3000);
    expect(offsetMs).toBe(-1500);
    expect(pairs).toHaveLength(10_000);
  });
});

describe("hostile timings", () => {
  it("stays bounded when 10 000 cues share one timestamp", () => {
    const same = Array.from({ length: 10_000 }, (_, i) => cue(String(i), 0, 1000));
    const started = performance.now();
    const { pairs } = alignTracks(same, same);
    expect(performance.now() - started).toBeLessThan(5000);
    expect(pairs.flatMap((p) => p.primary)).toHaveLength(10_000);
    expect(pairs.flatMap((p) => p.secondary)).toHaveLength(10_000);
  });

  it("tolerates inverted cues and offsets larger than the track", () => {
    const a = [cue("a1", 5000, 1000), cue("a2", 6000, 7000)];
    const b = [cue("b1", 0, 1000)];
    const { pairs } = alignTracks(a, b, { offsetMs: 1_000_000 });
    expect(pairs.flatMap((p) => p.primary)).toHaveLength(2);
    expect(pairs.flatMap((p) => p.secondary)).toHaveLength(1);
  });
});

describe("estimateOffset", () => {
  it("finds a constant shift between releases", () => {
    const a = [0, 3100, 7000, 8200, 12_500, 15_000].map((t, i) => cue(String(i), t, t + 900));
    const b = a.map((c) => ({ ...c, startMs: c.startMs + 4200, endMs: c.endMs + 4200 }));
    expect(estimateOffset(a, b)).toBe(-4200);
  });

  it("returns 0 when nothing is comparable", () => {
    expect(estimateOffset([], [cue("b", 0, 1)])).toBe(0);
  });
});
