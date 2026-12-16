import { ProviderError } from "@lumiglot/core";
import { UploadError } from "@lumiglot/providers";
import { SubtitleParseError } from "@lumiglot/subtitles";
import { describe, expect, it } from "vitest";
import { flowError, flowErrorDetail, selectionTitle, trackQuery } from "./flow";

const details = {
  providerId: "tmdb",
  id: "1396",
  kind: "series" as const,
  title: "Breaking Bad",
  year: 2008,
};

describe("watch flow helpers", () => {
  it("names movies and episodes", () => {
    expect(
      selectionTitle({ details: { ...details, kind: "movie", title: "The Matrix", year: 1999 } }),
    ).toBe("The Matrix (1999)");
    expect(
      selectionTitle({ details, episode: { season: 1, number: 2, title: "Cat's in the Bag..." } }),
    ).toBe("Breaking Bad · S01E02 · Cat's in the Bag...");
  });

  it("builds subtitle queries from the best id available", () => {
    const movie = { ...details, kind: "movie" as const, id: "603" };
    expect(trackQuery({ details: { ...movie, imdbId: "tt0133093" } }, "en")).toEqual({
      lang: "en",
      imdbId: "tt0133093",
    });
    expect(trackQuery({ details: movie }, "es")).toEqual({ lang: "es", tmdbId: 603 });
    expect(trackQuery({ details: { ...movie, id: "x1" } }, "en")).toEqual({
      lang: "en",
      title: "Breaking Bad",
    });
    expect(trackQuery({ details, episode: { season: 2, number: 3, title: "e" } }, "en")).toEqual({
      lang: "en",
      tmdbId: 1396,
      season: 2,
      episode: 3,
    });
  });

  it("maps every failure to a fixed message key", () => {
    expect(flowError(new UploadError("too-large"))).toBe("watch.error.tooLarge");
    expect(flowError(new UploadError("unsupported-type"))).toBe("watch.error.fileType");
    expect(flowError(new SubtitleParseError("no-cues", "x"))).toBe("watch.error.badFile");
    expect(flowError(new SubtitleParseError("too-many-cues", "x"))).toBe("watch.error.tooLarge");
    expect(flowError(new ProviderError("missing-key", "tmdb", "x"))).toBe("watch.error.needKeys");
    expect(flowError(new ProviderError("unauthorized", "tmdb", "x"))).toBe(
      "settings.error.unauthorized",
    );
    expect(flowError(new Error("boom"))).toBe("settings.error.generic");
    expect(flowError(new ProviderError("http", "opensubtitles", "x", 406))).toBe(
      "watch.error.quota",
    );
  });

  it("gives a safe technical detail for bug reports", () => {
    expect(
      flowErrorDetail(
        new ProviderError(
          "http",
          "opensubtitles",
          "HTTP 502 at relay.test/opensubtitles/file",
          502,
        ),
      ),
    ).toBe("[opensubtitles] HTTP 502 at relay.test/opensubtitles/file");
    expect(flowErrorDetail(new UploadError("too-large"))).toBe("too-large");
    expect(flowErrorDetail("weird")).toBeNull();
  });
});
