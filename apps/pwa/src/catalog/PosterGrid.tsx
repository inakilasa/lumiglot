import type { CatalogItem } from "@lumiglot/core";
import { useEffect, useRef } from "react";
import type { MessageKey, Translate } from "../i18n/i18n";
import { TaskStatus } from "../watch/TaskStatus";
import { itemKey } from "./merge";
import { Poster, PosterGhosts } from "./Poster";
import type { Source } from "./pages";
import { usePosters } from "./usePosters";

interface Props {
  source: Source;
  label: string;
  locale: string;
  t: Translate;
  onPick: (item: CatalogItem) => void;
  onError?: (error: MessageKey) => void;
}

/** All the titles of a list or a search: more come by themselves near the end, or with the button. */
export function PosterGrid({ source, label, locale, t, onPick, onError }: Props) {
  const { items, hasMore, busy, error, detail, more } = usePosters(source, locale);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (error) onError?.(error);
  }, [error, onError]);
  // Watched again after each page, so a page too short to fill the screen brings the next one.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `items` restarts the watch
  useEffect(() => {
    const target = button.current;
    if (!target || busy || error || !("IntersectionObserver" in window)) return;
    const watcher = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) more();
      },
      { rootMargin: "600px" },
    );
    watcher.observe(target);
    return () => watcher.disconnect();
  }, [items, hasMore, busy, error, more]);

  return (
    <>
      <ul className="poster-grid" aria-label={label} aria-busy={busy}>
        {items === null && !error && <PosterGhosts count={9} />}
        {items?.map((item) => (
          <li key={itemKey(item)}>
            <Poster item={item} t={t} onPick={onPick} />
          </li>
        ))}
      </ul>
      <TaskStatus busy={busy} error={error} detail={detail} t={t} />
      {items?.length === 0 && !busy && (
        <p role="status" className="hint">
          {t("watch.search.none")}
        </p>
      )}
      {error && (
        <button type="button" onClick={more}>
          {t("catalog.retry")}
        </button>
      )}
      {hasMore && !error && (
        <button type="button" ref={button} disabled={busy} onClick={more}>
          {t("catalog.more")}
        </button>
      )}
    </>
  );
}
