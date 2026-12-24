import type { Cue, RankedCandidate, StoredTrack, SubtitleCandidate } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import {
  type AutoDeps,
  autoPickNative,
  autoPickStudy,
  knownRuntimeMin,
  newBudget,
} from "./auto-pick";
import type { FetchedTrack, Selection } from "./flow";

const movie: Selection = {
  details: { providerId: "tmdb", id: "603", kind: "movie", title: "The Matrix", runtimeMin: 120 },
};
const cand = (id: string, extra: Partial<SubtitleCandidate> = {}): SubtitleCandidate => ({
  providerId: "opensubtitles",
  id,
  lang: "en",
  release: id,
  format: "srt",
  downloads: 9000,
  rating: 8,
  hearingImpaired: false,
  ...extra,
});
const ranked = (...c: SubtitleCandidate[]): RankedCandidate[] =>
  c.map((candidate, i) => ({ candidate, score: 1 - i / 10 }));
const cues = (endMin: number): Cue[] => [
  { id: "0", startMs: 1000, endMs: endMin * 60_000, text: "hi" },
];

function setup(options: {
  list?: RankedCandidate[];
  endMin?: Record<string, number>;
  stored?: Record<string, StoredTrack>;
  current?: () => boolean;
  failWith?: unknown;
}) {
  const calls: string[] = [];
  const deps: AutoDeps = {
    search: async (_s, lang) => {
      calls.push(`search:${lang}`);
      return options.list ?? [];
    },
    findStored: async (c) => options.stored?.[c.id],
    fetchTrack: async (c): Promise<FetchedTrack> => {
      calls.push(`fetch:${c.id}`);
      if (options.failWith) throw options.failWith;
      return {
        lang: c.lang,
        source: { provider: c.providerId, ref: c.id },
        cues: cues(options.endMin?.[c.id] ?? 115),
      };
    },
    store: async (_s, f) => {
      calls.push(`store:${f.source.ref}`);
      return {
        id: `t-${f.source.ref}`,
        lang: f.lang,
        source: f.source,
        cues: f.cues,
        createdAt: 1,
      };
    },
    isCurrent: options.current ?? (() => true),
  };
  return { deps, calls };
}

describe("autoPickStudy", () => {
  it("downloads, checks the length, saves and picks a clearly good track", async () => {
    const { deps, calls } = setup({ list: ranked(cand("a"), cand("b")) });
    const out = await autoPickStudy(movie, "en", deps, newBudget());
    expect(out).toMatchObject({ kind: "picked", candidate: { id: "a" } });
    expect(calls).toEqual(["search:en", "fetch:a", "store:a"]);
  });

  it("shows the list when the best is weak, missing data, the wrong language or absent", async () => {
    for (const [list, reason] of [
      [ranked(cand("w", { downloads: 3 })), "weak"],
      [ranked(cand("m", { downloads: undefined as unknown as number })), "missing-data"],
      [ranked(cand("f", { lang: "fr" })), "wrong-language"],
      [[], "no-candidates"],
    ] as const) {
      const { deps, calls } = setup({ list: [...list] });
      const out = await autoPickStudy(movie, "en", deps, newBudget());
      expect(out).toMatchObject({ kind: "list", reason });
      expect(calls.filter((c) => c.startsWith("fetch"))).toEqual([]);
    }
  });

  it("tries exactly one more candidate when the length does not fit", async () => {
    const { deps, calls } = setup({
      list: ranked(cand("a"), cand("b"), cand("c")),
      endMin: { a: 40, b: 118, c: 118 },
    });
    const out = await autoPickStudy(movie, "en", deps, newBudget());
    expect(out).toMatchObject({ kind: "picked", candidate: { id: "b" } });
    expect(calls.filter((c) => c.startsWith("fetch"))).toEqual(["fetch:a", "fetch:b"]);
  });

  it("gives up with the list after the single retry also misfits", async () => {
    const { deps, calls } = setup({
      list: ranked(cand("a"), cand("b"), cand("c")),
      endMin: { a: 40, b: 30, c: 118 },
    });
    const out = await autoPickStudy(movie, "en", deps, newBudget());
    expect(out).toMatchObject({ kind: "list", reason: "length" });
    expect(calls.filter((c) => c.startsWith("fetch"))).toHaveLength(2);
    expect(calls.some((c) => c.startsWith("store"))).toBe(false);
  });

  it("skips the length check when the runtime is unknown", async () => {
    const series: Selection = { details: { ...movie.details, kind: "series" } };
    const { deps } = setup({ list: ranked(cand("a")), endMin: { a: 5 } });
    expect(knownRuntimeMin(series)).toBeUndefined();
    expect((await autoPickStudy(series, "en", deps, newBudget())).kind).toBe("picked");
  });

  it("reuses a saved track instead of downloading again", async () => {
    const saved: StoredTrack = {
      id: "t-a",
      lang: "en",
      source: { provider: "opensubtitles", ref: "a" },
      cues: cues(116),
      createdAt: 1,
    };
    const { deps, calls } = setup({ list: ranked(cand("a")), stored: { a: saved } });
    const budget = newBudget();
    const out = await autoPickStudy(movie, "en", deps, budget);
    expect(out).toMatchObject({ kind: "picked", track: saved });
    expect(calls).toEqual(["search:en"]);
    expect(budget.study).toBe(1);
  });

  it("never downloads twice for one title: the spent budget forces the list", async () => {
    const { deps, calls } = setup({ list: ranked(cand("a")), failWith: new Error("quota") });
    const budget = newBudget();
    const first = await autoPickStudy(movie, "en", deps, budget);
    expect(first).toMatchObject({ kind: "list", reason: "failed" });
    const again = await autoPickStudy(movie, "en", deps, budget);
    expect(again).toMatchObject({ kind: "list", reason: "failed" });
    expect(calls.filter((c) => c.startsWith("fetch"))).toHaveLength(1);
  });

  it("drops a stale result: nothing is saved once the learner moved on", async () => {
    let current = true;
    const { deps, calls } = setup({ list: ranked(cand("a")) });
    const slowFetch = deps.fetchTrack;
    deps.fetchTrack = async (c) => {
      const fetched = await slowFetch(c);
      current = false; // the learner picks another film while this downloads
      return fetched;
    };
    deps.isCurrent = () => current;
    const out = await autoPickStudy(movie, "en", deps, newBudget());
    expect(out).toEqual({ kind: "stale" });
    expect(calls.some((c) => c.startsWith("store"))).toBe(false);
  });

  it("drops a stale search before deciding anything", async () => {
    const { deps, calls } = setup({ list: ranked(cand("a")), current: () => false });
    expect(await autoPickStudy(movie, "en", deps, newBudget())).toEqual({ kind: "stale" });
    expect(calls).toEqual(["search:en"]);
  });
});

describe("autoPickNative", () => {
  const no = Promise.resolve(false);
  it("returns the fetched native cues without saving them", async () => {
    const { deps, calls } = setup({ list: ranked(cand("n", { lang: "es" })) });
    const out = await autoPickNative(movie, "es", deps, newBudget(), no);
    expect(out.kind).toBe("found");
    expect(calls).toEqual(["search:es", "fetch:n"]);
  });

  it("is none, never an error, when there is no track, a weak one or a failure", async () => {
    const empty = setup({ list: [] });
    expect(await autoPickNative(movie, "es", empty.deps, newBudget(), no)).toEqual({
      kind: "none",
    });
    const weak = setup({ list: ranked(cand("n", { lang: "es", downloads: 2 })) });
    expect(await autoPickNative(movie, "es", weak.deps, newBudget(), no)).toEqual({ kind: "none" });
    const broken = setup({ list: ranked(cand("n", { lang: "es" })), failWith: new Error("x") });
    expect(await autoPickNative(movie, "es", broken.deps, newBudget(), no)).toEqual({
      kind: "none",
    });
  });

  it("downloads nothing when the saved track already has the native line, or the budget is spent", async () => {
    const { deps, calls } = setup({ list: ranked(cand("n", { lang: "es" })) });
    const has = await autoPickNative(movie, "es", deps, newBudget(), Promise.resolve(true));
    expect(has).toEqual({ kind: "none" });
    const spent = { ...newBudget(), native: 0 };
    expect(await autoPickNative(movie, "es", deps, spent, no)).toEqual({ kind: "none" });
    expect(calls.filter((c) => c.startsWith("fetch"))).toEqual([]);
  });
});
