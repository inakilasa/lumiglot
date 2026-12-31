import type { CatalogItem } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import { catalogLanguage } from "../watch/catalog-language";
import { genresFor } from "./CatalogFilters";
import { appendNew } from "./merge";
import { rowsFor } from "./rows";

const item = (id: string, kind: CatalogItem["kind"] = "movie"): CatalogItem => ({
  providerId: "tmdb",
  id,
  kind,
  title: id,
});

describe("catalog", () => {
  it("never shows a title twice, but a film and a series may share a number", () => {
    const joined = appendNew(
      [item("1"), item("2")],
      [item("2"), item("1", "series"), item("3"), item("3")],
    );
    expect(joined.map((i) => `${i.kind}${i.id}`)).toEqual([
      "movie1",
      "movie2",
      "series1",
      "movie3",
    ]);
  });

  it("keeps every row to the kind chosen, in the language being learned", () => {
    for (const row of rowsFor("series", "fr")) expect(row.list.kind).toBe("series");
    const langs = rowsFor(undefined, "pt-BR").map((row) => row.list.originalLang);
    expect(langs).toContain("pt");
    const ids = rowsFor("movie", "en").map((row) => row.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("offers series only the genres they have", () => {
    expect(genresFor("series")).not.toContain("horror");
    expect(genresFor(undefined)).toContain("horror");
  });

  it("asks for texts in the interface language", () => {
    expect([catalogLanguage("es"), catalogLanguage(), catalogLanguage("xx")]).toEqual([
      "es-ES",
      "en-US",
      "en-US",
    ]);
  });
});
