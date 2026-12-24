// Before/after of M7d-T1 with MOCKED latency (no real network): counts clicks and requests and the
// virtual waiting time between choosing the film and having a playable, native-aware track.
// Run `pnpm test -- apps/pwa/src/watch/measure.test.ts` to print the numbers quoted in the PR.
import type { RankedCandidate, StoredTrack, SubtitleCandidate } from "@lumiglot/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type AutoDeps, autoPickNative, autoPickStudy, newBudget } from "./auto-pick";
import type { Selection } from "./flow";

const LATENCY_MS = 300;
const selection: Selection = {
  details: { providerId: "tmdb", id: "603", kind: "movie", title: "The Matrix", runtimeMin: 120 },
};
const cand = (id: string, lang: string): SubtitleCandidate => ({
  providerId: "opensubtitles",
  id,
  lang,
  release: id,
  format: "srt",
  downloads: 9000,
  rating: 8,
  hearingImpaired: false,
});

function meteredDeps() {
  const stats = { requests: 0, maxParallel: 0, running: 0 };
  const request = async () => {
    stats.requests += 1;
    stats.running += 1;
    stats.maxParallel = Math.max(stats.maxParallel, stats.running);
    await new Promise((done) => setTimeout(done, LATENCY_MS));
    stats.running -= 1;
  };
  const deps: AutoDeps = {
    search: async (_s, lang): Promise<RankedCandidate[]> => {
      await request();
      return [{ candidate: cand(`c-${lang}`, lang), score: 1 }];
    },
    findStored: async () => undefined,
    // OpenSubtitles download = one call for the link, one for the file.
    fetchTrack: async (c) => {
      await request();
      await request();
      return {
        lang: c.lang,
        source: { provider: c.providerId, ref: c.id },
        cues: [{ id: "0", startMs: 1000, endMs: 115 * 60_000, text: "x" }],
      };
    },
    store: async (_s, f): Promise<StoredTrack> => ({
      id: f.source.ref,
      lang: f.lang,
      source: f.source,
      cues: f.cues,
      createdAt: 1,
    }),
    isCurrent: () => true,
  };
  return { deps, stats };
}

describe("watch flow, mocked latency", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("before: every step waits for a click; after: search and native run by themselves, in parallel", async () => {
    // BEFORE (the old flow): find, pick, add native — each a click, each after the previous finished.
    const before = meteredDeps();
    const t0 = Date.now();
    for (const lang of ["en", "es"]) {
      const [best] = await Promise.all([
        before.deps.search(selection, lang),
        vi.advanceTimersByTimeAsync(LATENCY_MS),
      ]).then(([r]) => r);
      const download = before.deps.fetchTrack((best as RankedCandidate).candidate);
      await vi.advanceTimersByTimeAsync(LATENCY_MS * 2);
      await download;
    }
    const beforeMs = Date.now() - t0;

    // AFTER: one chain for the study track, one for the native track, started together.
    const after = meteredDeps();
    const t1 = Date.now();
    const budget = newBudget();
    const study = autoPickStudy(selection, "en", after.deps, budget);
    const native = autoPickNative(selection, "es", after.deps, budget, Promise.resolve(false));
    await vi.advanceTimersByTimeAsync(LATENCY_MS * 3);
    const [studyOut, nativeOut] = await Promise.all([study, native]);
    const afterMs = Date.now() - t1;

    expect(studyOut.kind).toBe("picked");
    expect(nativeOut.kind).toBe("found");
    const report = {
      latencyPerRequestMs: LATENCY_MS,
      before: {
        clicksAfterTitle: 4,
        requests: before.stats.requests,
        maxParallel: before.stats.maxParallel,
        waitMs: beforeMs,
      },
      after: {
        clicksAfterTitle: 1,
        requests: after.stats.requests,
        maxParallel: after.stats.maxParallel,
        waitMs: afterMs,
      },
    };
    console.info(`M7D_MEASURE ${JSON.stringify(report)}`);
    expect(after.stats.requests).toBe(before.stats.requests);
    expect(afterMs).toBeLessThan(beforeMs);
    expect(after.stats.maxParallel).toBe(2);
  });
});
