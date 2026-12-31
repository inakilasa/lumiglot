import type { CatalogGenre, CatalogKind } from "@lumiglot/core";
import { useMemo, useState } from "react";
import { fill } from "../history/fill";
import type { Translate } from "../i18n/i18n";
import { genresFor } from "./CatalogFilters";
import type { Source } from "./pages";
import { type Row, rowsFor, rowTitle } from "./rows";

interface Options {
  initialQuery: string;
  /** The language being learned (ISO 639-1). */
  lang: string;
  locale: string;
  t: Translate;
}

/** What the catalog shows: a search, all of a genre, all of a row, or (no source) its rows. */
export function useCatalogView({ initialQuery, lang, locale, t }: Options) {
  const [query, setQuery] = useState(initialQuery);
  const [kind, setKind] = useState<CatalogKind | undefined>();
  const [genre, setGenre] = useState<CatalogGenre | null>(null);
  const [row, setRow] = useState<Row | null>(null);
  const [onlyOriginal, setOnlyOriginal] = useState(false);
  const rows = useMemo(() => rowsFor(kind, lang), [kind, lang]);

  const ofKind = kind ? { kind } : {};
  let source: Source | null = null;
  let label = "";
  if (query) {
    source = { query, ...ofKind };
    label = fill(t("catalog.resultsFor"), { query });
  } else if (genre) {
    const originalLang = onlyOriginal ? { originalLang: lang } : {};
    source = { list: { sort: "popular", genre, ...ofKind, ...originalLang } };
    label = t(`catalog.genre.${genre}`);
  } else if (row) {
    source = { list: row.list };
    label = rowTitle(row, lang, locale, t);
  }
  const pickKind = (next: CatalogKind | undefined) => {
    setKind(next);
    setRow(null);
    if (genre && !genresFor(next).includes(genre)) setGenre(null);
  };
  const pickGenre = (next: CatalogGenre | null) => {
    setGenre(next);
    setRow(null);
  };
  return {
    source,
    label,
    rows,
    query,
    setQuery,
    kind,
    pickKind,
    genre,
    pickGenre,
    openRow: !query && !genre ? row : null,
    setRow,
    onlyOriginal,
    setOnlyOriginal,
  };
}
