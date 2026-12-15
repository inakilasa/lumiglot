import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createProviderContext } from "@lumiglot/core";
import { fakeFetch } from "@lumiglot/core/testing";
import { describe, expect, it } from "vitest";
import { tmdbProvider } from "./index";

const fixture = (name: string) =>
  readFileSync(join(import.meta.dirname, "__fixtures__", name), "utf8");
const API = "https://api.themoviedb.org/3";

function setup(routes: Parameters<typeof fakeFetch>[0], token: string | null = "user-token") {
  const fake = fakeFetch(routes);
  const ctx = createProviderContext({
    provider: tmdbProvider,
    fetch: fake.fetch,
    readSecret: () => token ?? undefined,
  });
  return { ctx, calls: fake.calls };
}

describe("tmdb catalog provider (hand-written fixtures shaped from the TMDB OpenAPI spec)", () => {
  it("searches movies and series, dropping people", async () => {
    const url = `${API}/search/multi?language=en-US&query=matrix+%26+bad&include_adult=false&page=1`;
    const { ctx, calls } = setup({ [url]: { body: fixture("search.json") } });
    const items = await tmdbProvider.search("  matrix & bad ", ctx);
    expect(items).toEqual([
      { providerId: "tmdb", id: "603", kind: "movie", title: "The Matrix", year: 1999 },
      { providerId: "tmdb", id: "1396", kind: "series", title: "Breaking Bad", year: 2008 },
      { providerId: "tmdb", id: "999999", kind: "movie", title: "Untitled Project" },
    ]);
    expect(calls[0]?.headers.Authorization).toBe("Bearer user-token");
  });

  it("returns nothing for a blank query without calling the network", async () => {
    const { ctx, calls } = setup({});
    expect(await tmdbProvider.search("   ", ctx)).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it("gets movie details with the IMDb id", async () => {
    const { ctx } = setup({
      [`${API}/movie/603?language=en-US`]: { body: fixture("movie-603.json") },
    });
    expect(await tmdbProvider.details({ id: "603", kind: "movie" }, ctx)).toEqual({
      providerId: "tmdb",
      id: "603",
      kind: "movie",
      title: "The Matrix",
      year: 1999,
      imdbId: "tt0133093",
      runtimeMin: 136,
    });
  });

  it("gets series details with seasons (no specials) and external ids", async () => {
    const url = `${API}/tv/1396?language=en-US&append_to_response=external_ids`;
    const { ctx } = setup({ [url]: { body: fixture("tv-1396.json") } });
    expect(await tmdbProvider.details({ id: "1396", kind: "series" }, ctx)).toEqual({
      providerId: "tmdb",
      id: "1396",
      kind: "series",
      title: "Breaking Bad",
      year: 2008,
      imdbId: "tt0903747",
      runtimeMin: 45,
      seasons: [
        { number: 1, episodeCount: 7 },
        { number: 2, episodeCount: 13 },
      ],
    });
  });

  it("lists the episodes of a season", async () => {
    const url = `${API}/tv/1396/season/1?language=en-US`;
    const { ctx } = setup({ [url]: { body: fixture("tv-1396-season-1.json") } });
    expect(await tmdbProvider.episodes("1396", 1, ctx)).toEqual([
      { season: 1, number: 1, title: "Pilot", runtimeMin: 59 },
      { season: 1, number: 2, title: "Cat's in the Bag..." },
    ]);
  });

  it("rejects ids and seasons that could change the request path", async () => {
    const { ctx, calls } = setup({});
    await expect(
      tmdbProvider.details({ id: "603/../account", kind: "movie" }, ctx),
    ).rejects.toMatchObject({
      code: "invalid-request",
    });
    await expect(tmdbProvider.episodes("1396", 0, ctx)).rejects.toMatchObject({
      code: "invalid-request",
    });
    await expect(tmdbProvider.details({ id: "0603", kind: "movie" }, ctx)).rejects.toMatchObject({
      code: "invalid-request",
    });
    await expect(tmdbProvider.episodes("1396", 1.5, ctx)).rejects.toMatchObject({
      code: "invalid-request",
    });
    expect(calls).toHaveLength(0);
  });

  it("fails cleanly without a token or on an unexpected shape", async () => {
    const noKey = setup({}, null);
    await expect(tmdbProvider.search("x", noKey.ctx)).rejects.toMatchObject({
      code: "missing-key",
    });
    const url = `${API}/movie/603?language=en-US`;
    const bad = setup({ [url]: { body: '{"id":"603"}' } });
    await expect(tmdbProvider.details({ id: "603", kind: "movie" }, bad.ctx)).rejects.toMatchObject(
      {
        code: "invalid-response",
      },
    );
  });
});
