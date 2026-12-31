import type { CatalogItem } from "@lumiglot/core";
import { useEffect, useId, useMemo } from "react";
import type { MessageKey, Translate } from "../i18n/i18n";
import { itemKey } from "./merge";
import { Poster, PosterGhosts } from "./Poster";
import { type Row, rowTitle } from "./rows";
import { usePosters } from "./usePosters";

interface Props {
  row: Row;
  /** The language being learned, named in some titles. */
  targetLang: string;
  locale: string;
  t: Translate;
  onPick: (item: CatalogItem) => void;
  onAll: (row: Row) => void;
  /** The way to the rest of its titles, in words. */
  allLabel: string;
  /** A row that fails shows nothing by itself. */
  onError?: (error: MessageKey) => void;
}

/** A row of posters that slides sideways, and the way to all of its titles. */
export function PosterRow(props: Props) {
  const { row, locale, t, onPick, onAll, allLabel, onError } = props;
  const id = useId();
  const source = useMemo(() => ({ list: row.list }), [row.list]);
  const { items, error } = usePosters(source, locale);
  useEffect(() => {
    if (error) onError?.(error);
  }, [error, onError]);
  if (items?.length === 0 || error) return null;
  const title = rowTitle(row, props.targetLang, locale, t);
  return (
    <section className="poster-row" aria-labelledby={id}>
      <div className="poster-row-head">
        <h3 id={id}>{title}</h3>
        <button
          type="button"
          className="quiet"
          aria-label={`${allLabel}: ${title}`}
          onClick={() => onAll(row)}
        >
          {allLabel}
        </button>
      </div>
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
    </section>
  );
}
