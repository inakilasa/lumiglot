import type { HistoryEntry, StoredTrack } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import { entryInput, nextEpisodeRef, offeredPosition, selectionOf } from "./entry";
import { formatPosition, formatWhen } from "./when";

const track: StoredTrack = {
  id: "t1",
  lang: "en",
  source: { provider: "opensubtitles", ref: "9" },
  cues: [],
  createdAt: 1,
};
const series: HistoryEntry = {
  id: "tmdb:series:1",
  kind: "series",
  providerId: "tmdb",
  catalogId: "1",
  title: "Show",
  seasons: [
    { number: 0, episodeCount: 2 },
    { number: 1, episodeCount: 3 },
    { number: 2, episodeCount: 0 },
    { number: 3, episodeCount: 5 },
  ],
  episode: { season: 1, number: 2, title: "Two" },
  lang: "en",
  trackId: "t1",
  lastOpenedAt: 1,
};

describe("entries", () => {
  it("round-trips a selection through an entry", () => {
    const selection = {
      details: {
        providerId: "tmdb",
        id: "1",
        kind: "series" as const,
        title: "Show",
        seasons: series.seasons ?? [],
      },
      episode: { season: 1, number: 2, title: "Two", runtimeMin: 45 },
    };
    const input = entryInput(track, { selection, lang: "en", candidate: null }, 5000);
    expect(input).toMatchObject({ kind: "series", catalogId: "1", positionMs: 5000 });
    expect(selectionOf({ ...input, id: "x", lastOpenedAt: 1 })).toEqual(selection);
  });

  it("an own file is stored under its track's name", () => {
    expect(entryInput({ ...track, title: "peli.srt" }, null)).toMatchObject({
      kind: "file",
      title: "peli.srt",
    });
  });
});

describe("next episode", () => {
  it("is the next one in the season", () =>
    expect(nextEpisodeRef(series)).toEqual({ season: 1, number: 3 }));
  it("goes to the first of the next season with episodes at a season's end", () => {
    const end = { ...series, episode: { season: 1, number: 3, title: "x" } };
    expect(nextEpisodeRef(end)).toEqual({ season: 3, number: 1 });
  });
  it("is unknown at the very end, for films or without season data", () => {
    expect(nextEpisodeRef({ ...series, episode: { season: 3, number: 5, title: "x" } })).toBeNull();
    expect(nextEpisodeRef({ ...series, kind: "movie" })).toBeNull();
    expect(nextEpisodeRef({ ...series, episode: { season: 9, number: 1, title: "x" } })).toBeNull();
    const { seasons: _s, ...bare } = series;
    expect(nextEpisodeRef(bare)).toBeNull();
  });
});

describe("saved position", () => {
  const base = { ...series, kind: "movie" as const, episode: undefined, runtimeMin: 100 };
  it("is offered only when real and not at the end", () => {
    expect(offeredPosition(base)).toBeUndefined();
    expect(offeredPosition({ ...base, positionMs: 10_000 })).toBeUndefined();
    expect(offeredPosition({ ...base, positionMs: 600_000 })).toBe(600_000);
    expect(offeredPosition({ ...base, positionMs: 5_950_000 })).toBeUndefined();
  });
});

describe("formatting", () => {
  const now = Date.UTC(2026, 11, 24, 12);
  it("is relative in the locale, then a date", () => {
    expect(formatWhen(now - 2 * 3_600_000, now, "es")).toBe("hace 2 horas");
    expect(formatWhen(now - 3 * 86_400_000, now, "en")).toBe("3 days ago");
    expect(formatWhen(now - 30 * 86_400_000, now, "es")).toMatch(/nov/);
  });
  it("shows a position", () => {
    expect(formatPosition(62_000)).toBe("1:02");
    expect(formatPosition(3_723_000)).toBe("1:02:03");
  });
});
