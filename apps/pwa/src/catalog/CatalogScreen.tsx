import type { CatalogItem } from "@lumiglot/core";
import { useCallback, useEffect, useRef } from "react";
import { fill } from "../history/fill";
import type { MessageKey, Translate } from "../i18n/i18n";
import { languageName } from "../watch/language-name";
import { GenrePicker, KindPicker } from "./CatalogFilters";
import { CatalogRows } from "./CatalogRows";
import { PosterGrid } from "./PosterGrid";
import { SearchBox } from "./SearchBox";
import { useCatalogView } from "./useCatalogView";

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
  const lang = targetLang.split("-")[0] ?? targetLang;
  const view = useCatalogView({ initialQuery: initialQuery.trim(), lang, locale, t });
  const { source, label, openRow } = view;
  const onError = useCallback(
    (error: MessageKey) => {
      if (error === "watch.error.needKeys") onNeedsKey();
    },
    [onNeedsKey],
  );
  // «See all» is gone once pressed: its list's name takes the focus.
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!openRow) return;
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [openRow]);
  const closeRow = () => {
    document.getElementById("watch-title")?.focus({ preventScroll: true });
    view.setRow(null);
  };
  const shared = { locale, t, onPick, onError };
  return (
    <div className="catalog">
      <SearchBox t={t} initial={initialQuery} onQuery={view.setQuery} />
      <KindPicker kind={view.kind} t={t} onKind={view.pickKind} />
      {!view.query && (
        <GenrePicker kind={view.kind} genre={view.genre} t={t} onGenre={view.pickGenre} />
      )}
      {source && (
        <h3 ref={heading} tabIndex={-1}>
          {label}
        </h3>
      )}
      {!view.query && view.genre && (
        <label className="check">
          <input
            type="checkbox"
            checked={view.onlyOriginal}
            onChange={(event) => view.setOnlyOriginal(event.target.checked)}
          />
          {fill(t("catalog.onlyOriginal"), { lang: languageName(locale, lang) })}
        </label>
      )}
      {openRow && (
        <button type="button" className="quiet" onClick={closeRow}>
          {t("catalog.allRows")}
        </button>
      )}
      {source ? (
        <PosterGrid source={source} label={label} {...shared} />
      ) : (
        <CatalogRows rows={view.rows} lang={lang} onAll={view.setRow} {...shared} />
      )}
      <p className="attribution">{t("settings.tmdbAttribution")}</p>
    </div>
  );
}
