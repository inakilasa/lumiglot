import type { CatalogItem } from "@lumiglot/core";
import { useEffect, useId, useMemo } from "react";
import { fill } from "../history/fill";
import type { MessageKey, Translate } from "../i18n/i18n";
import { languageName } from "../watch/language-name";
import { TaskStatus } from "../watch/TaskStatus";
import { itemKey } from "./merge";
import { Poster, PosterGhosts } from "./Poster";
import type { Row } from "./rows";
import { usePosters } from "./usePosters";

interface Props {
  row: Row;
  /** The language being learned, named in some titles. */
  targetLang: string;
  locale: string;
  t: Translate;
  onPick: (item: CatalogItem) => void;
  onAll: (row: Row) => void;
  /** Extra on another screen: no error text, nothing at all when the catalog cannot be read. */
  quiet?: boolean;
  onError?: (error: MessageKey) => void;
}

export const rowTitle = (row: Row, targetLang: string, locale: string, t: Translate) =>
  fill(t(row.title), { lang: languageName(locale, targetLang) });

/** A row of posters that slides sideways, and the way to all of its titles. */
export function PosterRow(props: Props) {
  const { row, locale, t, onPick, onAll, quiet = false, onError } = props;
  const id = useId();
  const source = useMemo(() => ({ list: row.list }), [row.list]);
  const { items, busy, error, detail } = usePosters(source, locale);
  useEffect(() => {
    if (error) onError?.(error);
  }, [error, onError]);
  if (items?.length === 0 || (quiet && error)) return null;
  const title = rowTitle(row, props.targetLang, locale, t);
  return (
    <section className="poster-row" aria-labelledby={id}>
      <div className="poster-row-head">
        <h3 id={id}>{title}</h3>
        <button
          type="button"
          className="quiet"
          aria-label={`${t("catalog.seeAll")}: ${title}`}
          onClick={() => onAll(row)}
        >
          {t("catalog.seeAll")}
        </button>
      </div>
      {error ? (
        <TaskStatus busy={busy} error={error} detail={detail} t={t} />
      ) : (
        <ul className="poster-strip" aria-busy={items === null}>
          {items === null ? (
            <PosterGhosts count={4} />
          ) : (
            items.map((item) => (
              <li key={itemKey(item)}>
                <Poster item={item} t={t} onPick={onPick} />
              </li>
            ))
          )}
        </ul>
      )}
    </section>
  );
}
