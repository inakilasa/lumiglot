import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createProviderContext } from "@lumiglot/core";
import { fakeFetch } from "@lumiglot/core/testing";
import { describe, expect, it } from "vitest";
import { createOpenSubtitlesProvider, searchParams } from "./index";

const fixture = (name: string) =>
  readFileSync(join(import.meta.dirname, "__fixtures__", name), "utf8");
const RELAY = "https://relay.test";
const API = `${RELAY}/opensubtitles/api/v1`;
const provider = createOpenSubtitlesProvider(RELAY);

function setup(
  routes: Parameters<typeof fakeFetch>[0],
  secrets: Record<string, string> = { apiKey: "k" },
) {
  const fake = fakeFetch(routes);
  const ctx = createProviderContext({
    provider,
    fetch: fake.fetch,
    readSecret: (name) => secrets[name],
  });
  return { ctx, calls: fake.calls };
}

describe("opensubtitles search params", () => {
  it("sorts params alphabetically and uses parent ids for episodes", () => {
    expect(searchParams({ lang: "EN", imdbId: "tt0133093" })).toBe(
      "ai_translated=exclude&imdb_id=133093&languages=en",
    );
    expect(searchParams({ lang: "es", imdbId: "tt0903747", season: 1, episode: 2 })).toBe(
      "ai_translated=exclude&episode_number=2&languages=es&parent_imdb_id=903747&season_number=1",
    );
    expect(searchParams({ lang: "en", title: "  The Matrix " })).toContain("query=the+matrix");
    expect(searchParams({ lang: "en", tmdbId: 1396, season: 1, episode: 1 })).toContain(
      "parent_tmdb_id=1396",
    );
  });

  it("never sends default-valued params (OpenSubtitles redirects on them)", () => {
    const params = searchParams({ lang: "en", imdbId: "tt0133093", season: 1, episode: 1 });
    expect(params).not.toContain("machine_translated");
  });

  it("rejects searches that are empty or malformed", () => {
    expect(() => searchParams({ lang: "en" })).toThrow(
      expect.objectContaining({ code: "invalid-request" }),
    );
    expect(() => searchParams({ lang: "en&x=1", title: "a" })).toThrow();
    expect(() => searchParams({ lang: "en", imdbId: "0133093" })).toThrow();
    expect(() => searchParams({ lang: "en", title: "a", season: -1 })).toThrow();
    expect(() => searchParams({ lang: "en", tmdbId: 0 })).toThrow();
    expect(() => searchParams({ lang: "en", title: "字".repeat(200) })).toThrow(
      expect.objectContaining({ message: expect.stringContaining("too long") }),
    );
  });
});

describe("opensubtitles provider (fixtures shaped from the REST v1 docs)", () => {
  it("searches through the relay and maps candidates", async () => {
    const url = `${API}/subtitles?${searchParams({ lang: "en", imdbId: "tt0133093" })}`;
    const { ctx, calls } = setup(
      { [url]: { body: fixture("search.json") } },
      { apiKey: "k", loginToken: "jwt" },
    );
    const results = await provider.search({ lang: "en", imdbId: "tt0133093" }, ctx);
    expect(results).toEqual([
      {
        providerId: "opensubtitles",
        id: "1954677",
        lang: "en",
        release: "The.Matrix.1999.1080p.BluRay.x264",
        format: "srt",
        fps: 23.976,
        downloads: 152034,
        rating: 8.5,
        hearingImpaired: false,
      },
      {
        providerId: "opensubtitles",
        id: "7000002",
        lang: "en",
        release: "The.Matrix.1999.SDH",
        format: "srt",
        downloads: 900,
        rating: 0,
        hearingImpaired: true,
      },
    ]);
    expect(calls[0]?.headers["Api-Key"]).toBe("k");
    expect(calls[0]?.headers.Authorization).toBe("Bearer jwt");
  });

  it("downloads: asks for a link, then fetches the file through the relay", async () => {
    const link = JSON.parse(fixture("download.json")).link as string;
    const { ctx, calls } = setup(
      {
        [`${API}/download`]: { body: fixture("download.json") },
        [`${RELAY}/opensubtitles/file?url=${encodeURIComponent(link)}`]: {
          body: fixture("1954677.srt"),
        },
      },
      { apiKey: "k", loginToken: "jwt" },
    );
    const candidate = {
      providerId: "opensubtitles",
      id: "1954677",
      lang: "en",
      release: "x",
      format: "srt" as const,
    };
    expect(await provider.download(candidate, ctx)).toContain("Wake up, Neo...");
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.body).toBe('{"file_id":1954677}');
    expect(calls[0]?.headers.Authorization).toBe("Bearer jwt");
    expect(calls[1]?.headers["Api-Key"]).toBeUndefined();
    expect(calls[1]?.headers.Authorization).toBeUndefined();
  });

  it("refuses bad file ids and non-https relays", async () => {
    const { ctx, calls } = setup({});
    const bad = {
      providerId: "opensubtitles",
      id: "1/../x",
      lang: "en",
      release: "x",
      format: "srt" as const,
    };
    await expect(provider.download(bad, ctx)).rejects.toMatchObject({ code: "invalid-request" });
    expect(calls).toHaveLength(0);
    for (const bad of [
      "http://relay.test",
      "https://relay.test:8443",
      "https://u:p@relay.test",
      "nope",
    ]) {
      expect(() => createOpenSubtitlesProvider(bad), bad).toThrow();
    }
  });

  it("logs in for a per-user token", async () => {
    const { ctx, calls } = setup({ [`${API}/login`]: { body: '{"token":"jwt-1","status":200}' } });
    expect(await provider.login({ username: "u", password: "p" }, ctx)).toBe("jwt-1");
    expect(calls[0]?.body).toBe('{"username":"u","password":"p"}');
    await expect(provider.login({ username: "", password: "p" }, ctx)).rejects.toMatchObject({
      code: "invalid-request",
    });
  });
});

describe("opensubtitles provider: failure paths", () => {
  const query = { lang: "en", imdbId: "tt0133093" };
  const url = `${API}/subtitles?${searchParams(query)}`;

  it("needs an API key and makes no request without it", async () => {
    const { ctx, calls } = setup({}, {});
    await expect(provider.search(query, ctx)).rejects.toMatchObject({ code: "missing-key" });
    expect(calls).toHaveLength(0);
  });

  it("sends no Authorization header when the login token is empty", async () => {
    const { ctx, calls } = setup(
      { [url]: { body: '{"data":[]}' } },
      { apiKey: "k", loginToken: "" },
    );
    await provider.search(query, ctx);
    expect(calls[0]?.headers.Authorization).toBeUndefined();
  });

  it("lets the relay refuse download links to foreign hosts", async () => {
    const link = "https://evil.test/x.srt";
    const { ctx } = setup({
      [`${API}/download`]: { body: JSON.stringify({ link }) },
      [`${RELAY}/opensubtitles/file?url=${encodeURIComponent(link)}`]: {
        status: 404,
        body: "not found",
      },
    });
    const candidate = {
      providerId: "opensubtitles",
      id: "1",
      lang: "en",
      release: "x",
      format: "srt" as const,
    };
    await expect(provider.download(candidate, ctx)).rejects.toMatchObject({ code: "http" });
  });
});

describe("opensubtitles expired login", () => {
  const candidate = {
    providerId: "opensubtitles",
    id: "1954677",
    lang: "en",
    release: "x",
    format: "srt" as const,
  };
  const b64url = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
  const jwtWithExp = (exp: number) => `${b64url({ alg: "HS256" })}.${b64url({ exp })}.sig`;

  it("401 on download while a login token was sent means the session expired", async () => {
    const { ctx, calls } = setup(
      { [`${API}/download`]: { status: 401, body: "{}" } },
      { apiKey: "k", loginToken: "jwt" },
    );
    await expect(provider.download(candidate, ctx)).rejects.toMatchObject({
      code: "session-expired",
    });
    expect(calls).toHaveLength(1);
  });

  it("403 with a token stays a rejected key, not an expired session", async () => {
    const { ctx } = setup(
      { [`${API}/download`]: { status: 403, body: "{}" } },
      { apiKey: "k", loginToken: "jwt" },
    );
    await expect(provider.download(candidate, ctx)).rejects.toMatchObject({
      code: "unauthorized",
    });
  });

  it("401 without a login token still means a rejected key", async () => {
    const { ctx } = setup({ [`${API}/download`]: { status: 401, body: "{}" } });
    await expect(provider.download(candidate, ctx)).rejects.toMatchObject({
      code: "unauthorized",
    });
  });

  it("does not send a token whose exp has passed", async () => {
    const { ctx, calls } = setup(
      { [`${API}/download`]: { status: 406, body: "{}" } },
      { apiKey: "k", loginToken: jwtWithExp(1) },
    );
    await expect(provider.download(candidate, ctx)).rejects.toMatchObject({ status: 406 });
    expect(calls[0]?.headers.Authorization).toBeUndefined();
  });

  it("sends a token that has not expired", async () => {
    const { ctx, calls } = setup(
      { [`${API}/download`]: { status: 406, body: "{}" } },
      { apiKey: "k", loginToken: jwtWithExp(Math.floor(Date.now() / 1000) + 3600) },
    );
    await provider.download(candidate, ctx).catch(() => undefined);
    expect(calls[0]?.headers.Authorization).toMatch(/^Bearer /);
  });
});
