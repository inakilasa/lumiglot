import type { ProbeAsr, ProbeEvent } from "@lumiglot/sync";
import { describe, expect, it } from "vitest";
import {
  initialSearchState,
  MAX_PLACES,
  MAX_WORDS,
  type SearchAction,
  type SearchState,
  searchReducer,
} from "./search-state";

const asr = (heardMs: number, over: Partial<ProbeAsr> = {}): ProbeAsr => ({
  kind: "asr",
  heardMs,
  windowMs: 6_000,
  snippet: "",
  heard: ["alpha", "beta", "gamma"],
  words: 3,
  score: 5,
  margin: 1,
  candidates: [
    {
      mediaEndMs: 600_000 + heardMs,
      bits: 6,
      windows: 1,
      words: 2,
      matches: [{ word: "alpha", cue: 7 }],
    },
    {
      mediaEndMs: 90_000 + heardMs,
      bits: 3,
      windows: 1,
      words: 1,
      matches: [{ word: "beta", cue: 2 }],
    },
  ],
  reason: "low-score",
  locked: false,
  ...over,
});

const run = (events: ProbeEvent[], start = initialSearchState(7_200_000, true)): SearchState =>
  events.reduce((s, event) => searchReducer(s, { type: "probe", event } as SearchAction), start);

describe("searchReducer", () => {
  it("shows the level before any word", () => {
    const s = run([
      { kind: "level", heardMs: 1000, rmsDbfs: -30, peakDbfs: -20, speechShare: 0.4 },
    ]);
    expect(s.levelDb).toBe(-30);
    expect(s.words).toEqual([]);
    expect(s.status).toBe("listening");
  });

  it("adds heard words and ranked places, matching words to the place that has them", () => {
    const s = run([asr(8_000)]);
    expect(s.status).toBe("searching");
    expect(s.words.map((w) => w.text)).toEqual(["alpha", "beta", "gamma"]);
    expect(s.words[0]?.place).toBe(s.places[0]?.id);
    expect(s.words[1]?.place).toBe(s.places[1]?.id);
    expect(s.words[2]?.place).toBeNull(); // matches nowhere: stays dim
    expect(s.flights.map((f) => f.text)).toEqual(["alpha", "beta"]);
    expect(s.places[0]?.strength).toBeCloseTo(0.5);
  });

  it("keeps a place's id across windows and fades the ones that leave", () => {
    const first = run([asr(8_000)]);
    const [a, b] = first.places;
    const second = run(
      [
        asr(16_000, {
          candidates: [
            {
              mediaEndMs: 616_100,
              bits: 9,
              windows: 2,
              words: 3,
              matches: [{ word: "alpha", cue: 7 }],
            },
          ],
        }),
      ],
      first,
    );
    const lead = second.places.find((p) => !p.fading);
    expect(lead?.id).toBe(a?.id);
    expect(second.places.find((p) => p.id === b?.id)?.fading).toBe(true);
    const third = run([asr(24_000, { candidates: [] })], second);
    expect(third.places.every((p) => p.fading)).toBe(true);
    const fourth = run([asr(32_000, { candidates: [] })], third);
    expect(fourth.places).toEqual([]);
  });

  it("bounds words and places", () => {
    const events: ProbeEvent[] = [];
    for (let i = 0; i < 40; i++) {
      events.push(
        asr(8_000 * (i + 1), {
          candidates: Array.from({ length: 9 }, (_, k) => ({
            mediaEndMs: 100_000 * (k + 1) + i * 20_000,
            bits: 1,
            windows: 1,
            words: 1,
            matches: [],
          })),
        }),
      );
    }
    const s = run(events);
    expect(s.words.length).toBeLessThanOrEqual(MAX_WORDS);
    expect(s.places.length).toBeLessThanOrEqual(MAX_PLACES * 2);
  });

  it("on an asr lock the winner stays and the others go", () => {
    const s = run([
      asr(8_000, { reason: "chosen", locked: true }),
      {
        kind: "result",
        result: {
          kind: "locked",
          via: "asr",
          mediaTimeMs: 611_000,
          confidence: { score: 14, margin: 11 },
        } as never,
      },
    ]);
    expect(s.status).toBe("locked");
    expect(s.places).toHaveLength(1);
    expect(s.lock).toMatchObject({ via: "asr", mediaMs: 611_000 });
  });

  it("an envelope lock has no winning place", () => {
    const s = run([
      asr(8_000),
      { kind: "result", result: { kind: "locked", via: "envelope", mediaTimeMs: 5_000 } as never },
    ]);
    expect(s.places).toEqual([]);
    expect(s.lock).toMatchObject({ via: "envelope", placeId: null });
  });

  it("not found, and events after the end are ignored", () => {
    const s = run([{ kind: "result", result: { kind: "undecided", reason: "budget" } as never }]);
    expect(s.status).toBe("not-found");
    expect(run([asr(8_000)], s).words).toEqual([]);
  });

  it("without the model it keeps the envelope peaks only", () => {
    const s = run(
      [
        { kind: "asr-skipped", heardMs: 5_000, why: "no-model" },
        {
          kind: "checkpoint",
          heardMs: 30_000,
          windowMs: 30_000,
          speechShare: 0.5,
          candidates: [{ mediaEndMs: 1_000_000, score: 0.4 }],
          margin: 0.02,
          minMargin: 0.05,
          decision: "listen",
        },
      ],
      initialSearchState(7_200_000, false),
    );
    expect(s.model).toBe("none");
    expect(s.peaks).toEqual([{ mediaMs: 1_000_000, score: 0.4 }]);
    expect(s.words).toEqual([]);
  });
});
