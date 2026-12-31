// The rows of the catalog's front page, for each kind and the language being learned. Pure.
import type { CatalogKind, CatalogList } from "@lumiglot/core";
import { fill } from "../history/fill";
import type { MessageKey, Translate } from "../i18n/i18n";
import { languageName } from "../watch/language-name";

export interface Row {
  id: string;
  /** May hold {lang}: the language being learned. */
  title: MessageKey;
  list: CatalogList;
}

const trending = (kind?: CatalogKind): Row => ({
  id: "trending",
  title: "catalog.row.trending",
  list: { sort: "trending", ...(kind ? { kind } : {}) },
});

const original = (kind: CatalogKind, originalLang: string): Row => ({
  id: `original-${kind}`,
  title: kind === "movie" ? "catalog.row.originalMovies" : "catalog.row.originalSeries",
  list: { sort: "popular", kind, originalLang },
});

const rated = (kind: CatalogKind): Row => ({
  id: `rated-${kind}`,
  title: kind === "movie" ? "catalog.row.ratedMovies" : "catalog.row.ratedSeries",
  list: { sort: "rated", kind },
});

const genre = (name: "comedy" | "animation" | "scifi", kind: CatalogKind): Row => ({
  id: name,
  title: `catalog.genre.${name}`,
  list: { sort: "popular", kind, genre: name },
});

export function rowsFor(kind: CatalogKind | undefined, targetLang: string): Row[] {
  const lang = targetLang.split("-")[0] ?? targetLang;
  if (!kind)
    return [
      trending(),
      original("movie", lang),
      original("series", lang),
      rated("movie"),
      rated("series"),
    ];
  return [
    trending(kind),
    original(kind, lang),
    rated(kind),
    genre("comedy", kind),
    genre("animation", kind),
    genre("scifi", kind),
  ];
}

export const rowTitle = (row: Row, targetLang: string, locale: string, t: Translate) =>
  fill(t(row.title), { lang: languageName(locale, targetLang) });
