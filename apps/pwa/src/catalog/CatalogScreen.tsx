import type { CatalogGenre, CatalogItem, CatalogKind } from "@lumiglot/core";
import { useCallback, useMemo, useState } from "react";
import { fill } from "../history/fill";
import type { MessageKey, Translate } from "../i18n/i18n";
import { languageName } from "../watch/language-name";
import { GenrePicker, genresFor, KindPicker } from "./CatalogFilters";
import { PosterGrid } from "./PosterGrid";
import { PosterRow, rowTitle } from "./PosterRow";
import type { Source } from "./pages";
import { type Row, rowsFor } from "./rows";
import { SearchBox } from "./SearchBox";

interface Props {
  t: Translate;
  locale: string;
  targetLang: string;
  /** Searched at once (a title another source named). */
  initialQuery?: string;
  onPick: (item: CatalogItem) => void;
  /** The catalog cannot be read without the learner's own key. */
  onNeedsKey: () => void;
}

/** The whole catalog: rows to look through, everything of one genre or row, and the search. */
export function CatalogScreen(props: Props) {
  const { t, locale, targetLang, initialQuery = "", onPick, onNeedsKey } = props;
  const [query, setQuery] = useState(initialQuery.trim());
  const [kind, setKind] = useState<CatalogKind | undefined>();
  const [genre, setGenre] = useState<CatalogGenre | null>(null);
  const [row, setRow] = useState<Row | null>(null);
  const [onlyOriginal, setOnlyOriginal] = useState(false);
  const rows = useMemo(() => rowsFor(kind, targetLang), [kind, targetLang]);
  const onError = useCallback(
    (error: MessageKey) => {
      if (error === "watch.error.needKeys") onNeedsKey();
    },
    [onNeedsKey],
  );

  const pickKind = (next: CatalogKind | undefined) => {
    setKind(next);
    setRow(null);
    if (genre && !genresFor(next).includes(genre)) setGenre(null);
  };
  const lang = targetLang.split("-")[0] ?? targetLang;
  const source: Source | null = query
    ? { query, ...(kind ? { kind } : {}) }
    : genre
      ? {
          list: {
            sort: "popular",
            genre,
            ...(kind ? { kind } : {}),
            ...(onlyOriginal ? { originalLang: lang } : {}),
          },
        }
      : row
        ? { list: row.list }
        : null;
  const label = query
    ? fill(t("catalog.resultsFor"), { query })
    : genre
      ? t(`catalog.genre.${genre}`)
      : row
        ? rowTitle(row, targetLang, locale, t)
        : "";
  return (
    <div className="catalog">
      <SearchBox t={t} initial={initialQuery} onQuery={setQuery} />
      <KindPicker kind={kind} t={t} onKind={pickKind} />
      {!query && (
        <GenrePicker
          kind={kind}
          genre={genre}
          t={t}
          onGenre={(next) => {
            setGenre(next);
            setRow(null);
          }}
        />
      )}
      {source && <h3 className="catalog-label">{label}</h3>}
      {!query && genre && (
        <label className="check">
          <input
            type="checkbox"
            checked={onlyOriginal}
            onChange={(event) => setOnlyOriginal(event.target.checked)}
          />
          {fill(t("catalog.onlyOriginal"), { lang: languageName(locale, lang) })}
        </label>
      )}
      {!query && !genre && row && (
        <button type="button" className="quiet" onClick={() => setRow(null)}>
          {t("catalog.allRows")}
        </button>
      )}
      {source ? (
        <PosterGrid
          source={source}
          label={label}
          locale={locale}
          t={t}
          onPick={onPick}
          onError={onError}
        />
      ) : (
        rows.map((each) => (
          <PosterRow
            key={`${kind ?? "all"}-${each.id}`}
            row={each}
            targetLang={lang}
            locale={locale}
            t={t}
            onPick={onPick}
            onAll={(chosen) => {
              setRow(chosen);
              window.scrollTo(0, 0);
            }}
            onError={onError}
          />
        ))
      )}
      <p className="attribution">{t("settings.tmdbAttribution")}</p>
    </div>
  );
}
