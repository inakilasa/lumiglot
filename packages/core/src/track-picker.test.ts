import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { SubtitleCandidate } from "./providers/types";
import { rankCandidates, rerankWithRuntime, runtimeFit, scoreCandidate } from "./track-picker";

const base: SubtitleCandidate = {
  providerId: "p",
  id: "x",
  lang: "en",
  release: "r",
  format: "srt",
};
const make = (id: string, extra: Partial<SubtitleCandidate>) => ({ ...base, id, ...extra });

describe("track picker", () => {
  it("prefers popular, well-rated, non-SDH tracks by default", () => {
    const ranked = rankCandidates([
      make("sdh", { downloads: 100_000, rating: 9, hearingImpaired: true }),
      make("obscure", { downloads: 3, hearingImpaired: false }),
      make("popular", { downloads: 100_000, rating: 9, hearingImpaired: false }),
    ]);
    expect(ranked.map((r) => r.candidate.id)).toEqual(["popular", "sdh", "obscure"]);
  });

  it("follows the hearing-impaired preference and the video fps", () => {
    const tracks = [
      make("plain", { downloads: 1000, hearingImpaired: false, fps: 25 }),
      make("sdh", { downloads: 1000, hearingImpaired: true, fps: 23.976 }),
    ];
    expect(rankCandidates(tracks, { hearingImpaired: true })[0]?.candidate.id).toBe("sdh");
    const sameHi = [
      make("pal", { downloads: 1000, hearingImpaired: false, fps: 25 }),
      make("film", { downloads: 1000, hearingImpaired: false, fps: 23.976 }),
    ];
    expect(rankCandidates(sameHi, { fps: 25 })[0]?.candidate.id).toBe("pal");
    expect(rankCandidates(sameHi, { fps: 23.976 })[0]?.candidate.id).toBe("film");
  });

  it("keeps provider order on ties", () => {
    const ranked = rankCandidates([make("a", {}), make("b", {}), make("c", {})]);
    expect(ranked.map((r) => r.candidate.id)).toEqual(["a", "b", "c"]);
  });

  it("always scores between 0 and 1, even with odd numbers", () => {
    const number = fc.oneof(fc.double(), fc.constant(undefined));
    fc.assert(
      fc.property(
        number,
        number,
        number,
        fc.option(fc.boolean(), { nil: undefined }),
        (downloads, rating, fps, hi) => {
          const candidate = make("p", {
            ...(downloads === undefined ? {} : { downloads }),
            ...(rating === undefined ? {} : { rating }),
            ...(fps === undefined ? {} : { fps }),
            ...(hi === undefined ? {} : { hearingImpaired: hi }),
          });
          const score = scoreCandidate(candidate, { fps: 25 });
          return score >= 0 && score <= 1;
        },
      ),
    );
  });

  it("drops a wrong-cut track below a fitting one after download", () => {
    const ranked = rankCandidates([
      make("popular-wrong-cut", { downloads: 1_000_000, rating: 9 }),
      make("fits", { downloads: 500 }),
    ]);
    expect(ranked[0]?.candidate.id).toBe("popular-wrong-cut");
    const fits = new Map([
      ["popular-wrong-cut", runtimeFit(45 * 60_000, 120)],
      ["fits", runtimeFit(115 * 60_000, 120)],
    ]);
    expect(rerankWithRuntime(ranked, fits).map((r) => r.candidate.id)).toEqual([
      "fits",
      "popular-wrong-cut",
    ]);
  });

  it.each([
    [118 * 60_000, 120, 1],
    [100 * 60_000, 120, 1],
    [45 * 60_000, 120, 0],
    [130 * 60_000, 120, 0.747],
    [0, 120, 0.5],
    [60_000, 0, 0.5],
  ])("runtimeFit(%i ms, %i min) = %d", (lastCueEndMs, runtimeMin, expected) => {
    expect(runtimeFit(lastCueEndMs, runtimeMin)).toBe(expected);
  });
});
