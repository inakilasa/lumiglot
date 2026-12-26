import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { SubtitleCandidate } from "./providers/types";
import {
  decideAutoPick,
  lengthFitsRuntime,
  rankCandidates,
  rerankWithRuntime,
  runtimeFit,
  scoreCandidate,
} from "./track-picker";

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

  it("always scores between 0 and 1, even with odd numbers", async () => {
    const number = fc.oneof(fc.double(), fc.constant(undefined));
    await fc.assert(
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

describe("automatic pick rule", () => {
  const ranked = (...c: SubtitleCandidate[]) => rankCandidates(c);
  const good = make("g", { downloads: 5000, rating: 8, hearingImpaired: false });

  it("accepts a popular, plain, well-rated track in the wanted language", () => {
    const decision = decideAutoPick(ranked(good), "en");
    expect(decision).toEqual({ ok: true, candidate: good });
  });

  it("matches the base language (pt-BR is pt) and treats rating 0 as unrated", () => {
    const track = make("p", { lang: "pt-BR", downloads: 900, rating: 0 });
    expect(decideAutoPick(ranked(track), "pt").ok).toBe(true);
  });

  it("refuses weak tracks: few downloads, low rating, hearing impaired", () => {
    expect(decideAutoPick(ranked(make("a", { downloads: 499 })), "en")).toEqual({
      ok: false,
      reason: "weak",
    });
    expect(decideAutoPick(ranked(make("b", { downloads: 9000, rating: 4 })), "en")).toEqual({
      ok: false,
      reason: "weak",
    });
    expect(
      decideAutoPick(ranked(make("c", { downloads: 9000, hearingImpaired: true })), "en"),
    ).toEqual({ ok: false, reason: "weak" });
  });

  it("refuses with no candidates, another language or missing download data", () => {
    expect(decideAutoPick([], "en")).toEqual({ ok: false, reason: "no-candidates" });
    expect(decideAutoPick(ranked(make("f", { lang: "fr", downloads: 9000 })), "en")).toEqual({
      ok: false,
      reason: "wrong-language",
    });
    expect(decideAutoPick(ranked(make("m", {})), "en")).toEqual({
      ok: false,
      reason: "missing-data",
    });
    expect(decideAutoPick(ranked(make("n", { downloads: Number.NaN })), "en").ok).toBe(false);
  });

  it("judges only the best-ranked candidate", () => {
    const list = ranked(make("weak", { downloads: 10 }), make("strong", { downloads: 90_000 }));
    expect(decideAutoPick(list, "en")).toMatchObject({ ok: true, candidate: { id: "strong" } });
  });

  it("checks the length against the runtime only when it is known", () => {
    expect(lengthFitsRuntime(115 * 60_000, 120)).toBe(true);
    expect(lengthFitsRuntime(45 * 60_000, 120)).toBe(false);
    expect(lengthFitsRuntime(45 * 60_000, undefined)).toBe(true);
    expect(lengthFitsRuntime(0, 120)).toBe(true);
  });
});
