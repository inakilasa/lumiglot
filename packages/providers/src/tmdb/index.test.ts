import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createProviderContext } from "@lumiglot/core";
import { fakeFetch } from "@lumiglot/core/testing";
import { describe, expect, it } from "vitest";
import { catalogImageUrl } from "./images";
import { tmdbProvider, tmdbRelayProvider } from "./index";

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
    const found = await tmdbProvider.search("  matrix & bad ", ctx);
    expect(found.hasMore).toBe(false);
    expect(found.items).toEqual([
      { providerId: "tmdb", id: "603", kind: "movie", title: "The Matrix", year: 1999 },
      { providerId: "tmdb", id: "1396", kind: "series", title: "Breaking Bad", year: 2008 },
      { providerId: "tmdb", id: "999999", kind: "movie", title: "Untitled Project" },
    ]);
    expect(calls[0]?.headers.Authorization).toBe("Bearer user-token");
  });

  it("returns nothing for a blank query without calling the network", async () => {
    const { ctx, calls } = setup({});
    expect(await tmdbProvider.search("   ", ctx)).toEqual({ items: [], hasMore: false });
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
      genres: ["Action"],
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
      { season: 1, number: 1, title: "Pilot", runtimeMin: 59, still: "/x.jpg" },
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

const page = (results: unknown[], total_pages = 1) => ({
  body: JSON.stringify({ page: 1, total_pages, results }),
});
const film = (id: number, more = {}) => ({ id, title: `Film ${id}`, ...more });
const show = (id: number) => ({ id, name: `Show ${id}` });

describe("tmdb catalog: browsing", () => {
  it("lists what is popular this week, without adult titles or people", async () => {
    const url = `${API}/trending/all/week?language=es-ES&page=2`;
    const results = [
      {
        ...film(1, { original_title: "One", poster_path: "/a.jpg" }),
        media_type: "movie",
        vote_average: 7.86,
        vote_count: 100,
      },
      { ...film(2, { adult: true }), media_type: "movie" },
      { id: 3, media_type: "person", name: "Somebody" },
      {
        ...show(4),
        media_type: "tv",
        poster_path: "//evil.test/x.jpg",
        vote_average: 9,
        vote_count: 2,
      },
    ];
    const { ctx } = setup({ [url]: page(results, 9) });
    const list = { sort: "trending" } as const;
    expect(await tmdbProvider.browse(list, ctx, { language: "es-ES", page: 2 })).toEqual({
      items: [
        {
          providerId: "tmdb",
          id: "1",
          kind: "movie",
          title: "Film 1",
          originalTitle: "One",
          poster: "/a.jpg",
          rating: 7.9,
        },
        { providerId: "tmdb", id: "4", kind: "series", title: "Show 4" },
      ],
      hasMore: true,
    });
  });

  it("takes films and series in turns when both are wanted", async () => {
    const query = "language=en-US&include_adult=false&sort_by=popularity.desc";
    const { ctx } = setup({
      [`${API}/discover/movie?${query}&with_genres=878&with_original_language=en&page=1`]: page([
        film(1),
        film(2),
      ]),
      [`${API}/discover/tv?${query}&with_genres=10765&with_original_language=en&page=1`]: page(
        [show(3)],
        2,
      ),
    });
    const list = { sort: "popular", genre: "scifi", originalLang: "en" } as const;
    const { items, hasMore } = await tmdbProvider.browse(list, ctx);
    expect(items.map((item) => item.id)).toEqual(["1", "3", "2"]);
    expect(hasMore).toBe(true);
  });

  it("asks nothing for a genre series do not have, nor for impossible pages or languages", async () => {
    const { ctx, calls } = setup({});
    const list = { sort: "popular", genre: "horror", kind: "series" } as const;
    expect(await tmdbProvider.browse(list, ctx)).toEqual({ items: [], hasMore: false });
    const bad = { code: "invalid-request" };
    await expect(tmdbProvider.search("x", ctx, { page: 501 })).rejects.toMatchObject(bad);
    await expect(tmdbProvider.search("x", ctx, { language: "es&a=b" })).rejects.toMatchObject(bad);
    const lang = { sort: "popular", kind: "movie", originalLang: "en|es" } as const;
    await expect(tmdbProvider.browse(lang, ctx)).rejects.toMatchObject(bad);
    expect(calls).toHaveLength(0);
  });

  it("goes through the relay without any key", async () => {
    const relay = "https://lumiglot-relay.porton-7k2q.workers.dev/tmdb/3";
    const fake = fakeFetch({
      [`${relay}/search/movie?language=en-US&query=x&include_adult=false&page=1`]: page([film(1)]),
      [`${relay}/movie/1?language=en-US`]: { status: 503, body: "catalog not configured" },
      [`${relay}/movie/2?language=en-US`]: { status: 410, body: "catalog error" },
    });
    const ctx = createProviderContext({
      provider: tmdbRelayProvider,
      fetch: fake.fetch,
      readSecret: () => "never-sent",
    });
    const found = await tmdbRelayProvider.search("x", ctx, { kind: "movie" });
    expect(found.items).toHaveLength(1);
    expect(fake.calls[0]?.headers.Authorization).toBeUndefined();
    await expect(tmdbRelayProvider.details({ id: "1", kind: "movie" }, ctx)).rejects.toMatchObject({
      code: "missing-key",
    });
    await expect(tmdbRelayProvider.details({ id: "2", kind: "movie" }, ctx)).rejects.toMatchObject({
      code: "http",
    });
  });

  it("builds picture addresses only from plain names", () => {
    expect(catalogImageUrl("/aB_1-2.jpg", 342)).toBe("https://image.tmdb.org/t/p/w342/aB_1-2.jpg");
    for (const path of [
      undefined,
      "",
      "a.jpg",
      "/../a.jpg",
      "/a.svg",
      "/a.jpg?x",
      "//e.test/a.jpg",
    ])
      expect(catalogImageUrl(path, 342)).toBeNull();
  });
});
