import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createProviderContext, ProviderError } from "@lumiglot/core";
import { fakeFetch } from "@lumiglot/core/testing";
import { describe, expect, it } from "vitest";
import { exampleProvider } from "./index";

const fixture = (name: string) =>
  readFileSync(join(import.meta.dirname, "__fixtures__", name), "utf8");
const SEARCH = "https://api.example.org/v1/subtitles?lang=en&imdb_id=tt0000001";

function setup(routes: Parameters<typeof fakeFetch>[0], key: string | null = "user-key") {
  const fake = fakeFetch(routes);
  const ctx = createProviderContext({
    provider: exampleProvider,
    fetch: fake.fetch,
    readSecret: () => key ?? undefined,
  });
  return { ctx, calls: fake.calls };
}

describe("template provider (recorded fixtures, no network)", () => {
  it("searches and maps candidates", async () => {
    const { ctx, calls } = setup({ [SEARCH]: { body: fixture("search.json") } });
    const results = await exampleProvider.search({ lang: "en", imdbId: "tt0000001" }, ctx);
    expect(results).toEqual([
      {
        providerId: "example",
        id: "101",
        lang: "en",
        release: "Demo.Film.2024.1080p.WEB",
        format: "srt",
        fps: 23.976,
        downloads: 1200,
        hearingImpaired: false,
      },
      {
        providerId: "example",
        id: "102",
        lang: "en",
        release: "Demo.Film.2024.SDH",
        format: "vtt",
        hearingImpaired: true,
      },
    ]);
    expect(calls[0]?.headers["Api-Key"]).toBe("user-key");
  });

  it("downloads raw subtitle text", async () => {
    const { ctx } = setup({ "https://api.example.org/v1/files/101": { body: fixture("101.srt") } });
    const text = await exampleProvider.download(
      { providerId: "example", id: "101", lang: "en", release: "x", format: "srt" },
      ctx,
    );
    expect(text).toContain("Hello from the template.");
  });

  it("fails cleanly without a key or with an unexpected response", async () => {
    const noKey = setup({}, null);
    await expect(exampleProvider.search({ lang: "en" }, noKey.ctx)).rejects.toMatchObject({
      code: "missing-key",
    });
    const bad = setup({ [SEARCH]: { body: '{"results":[{"file_id":"oops"}]}' } });
    await expect(
      exampleProvider.search({ lang: "en", imdbId: "tt0000001" }, bad.ctx),
    ).rejects.toBeInstanceOf(ProviderError);
  });
});
