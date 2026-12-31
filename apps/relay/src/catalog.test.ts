import { describe, expect, it } from "vitest";
import { defaultConfig } from "./config";
import { handleRelay } from "./relay";

const ORIGIN = "https://inakilasa.github.io";
const TOKEN = "project-token";

function setup(response: () => Response = () => Response.json({ results: [] })) {
  const calls: { url: string; init: RequestInit }[] = [];
  const ask = (path: string, token: string | undefined = TOKEN, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    if (!headers.has("Origin")) headers.set("Origin", ORIGIN);
    return handleRelay(
      new Request(`https://relay.test${path}`, { ...init, headers }),
      defaultConfig,
      async (url, sent) => {
        calls.push({ url, init: sent });
        return response();
      },
      token,
    );
  };
  return { ask, calls };
}

describe("relay: catalog", () => {
  it("asks TMDB with the project's token and nothing of the visitor's", async () => {
    const { ask, calls } = setup();
    const response = await ask("/tmdb/3/search/multi?query=el%20padrino&language=es-ES", TOKEN, {
      headers: { Authorization: "Bearer visitor", Cookie: "a=1" },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN);
    expect(calls[0]?.url).toBe(
      "https://api.themoviedb.org/3/search/multi?language=es-ES&query=el+padrino",
    );
    const sent = new Headers(calls[0]?.init.headers);
    expect(sent.get("Authorization")).toBe(`Bearer ${TOKEN}`);
    expect(sent.get("Cookie")).toBeNull();
    expect(calls[0]?.init.redirect).toBe("manual");
  });

  it.each([
    "/tmdb/3/trending/all/week?language=es-ES&page=2",
    "/tmdb/3/discover/movie?sort_by=vote_average.desc&vote_count.gte=500&include_adult=false",
    "/tmdb/3/discover/tv?with_genres=35&with_original_language=en&sort_by=popularity.desc",
    "/tmdb/3/movie/603?language=en-US",
    "/tmdb/3/tv/1396?append_to_response=external_ids",
    "/tmdb/3/tv/1396/season/1",
  ])("answers %s", async (path) => {
    const { ask, calls } = setup();
    expect((await ask(path)).status).toBe(200);
    expect(calls).toHaveLength(1);
  });

  it.each([
    "/tmdb/3/account",
    "/tmdb/3/authentication/token/new",
    "/tmdb/3/movie/603/../../account",
    "/tmdb/3/movie/603/reviews",
    "/tmdb/3/discover/movie?include_adult=true",
    "/tmdb/3/movie/603?api_key=x",
    "/tmdb/3/movie/603?append_to_response=reviews",
    "/tmdb/3/search/multi?query=a&query=b",
    "/tmdb/3/search/multi?constructor=x",
    `/tmdb/3/search/multi?query=${"a".repeat(201)}`,
  ])("refuses %s", async (path) => {
    const { ask, calls } = setup();
    expect((await ask(path)).status).toBe(404);
    expect(calls).toHaveLength(0);
  });

  it("refuses other methods and other origins", async () => {
    const { ask, calls } = setup();
    expect((await ask("/tmdb/3/movie/603", TOKEN, { method: "POST" })).status).toBe(404);
    const foreign = { headers: { Origin: "https://evil.test" } };
    expect((await ask("/tmdb/3/movie/603", TOKEN, foreign)).status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it("says it has no catalog when there is no token", async () => {
    const { ask, calls } = setup();
    expect((await ask("/tmdb/3/movie/603", "")).status).toBe(503);
    expect(calls).toHaveLength(0);
  });

  it.each([
    [401, 503],
    [404, 410],
    [429, 429],
    [302, 502],
    [500, 502],
  ])("turns TMDB's %i into %i without its body", async (status, expected) => {
    const { ask } = setup(() => new Response(status === 302 ? null : "secret detail", { status }));
    const response = await ask("/tmdb/3/movie/603");
    expect(response.status).toBe(expected);
    expect(await response.text()).toBe("catalog error");
  });
});
