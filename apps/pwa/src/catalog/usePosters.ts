import type { CatalogItem } from "@lumiglot/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTask } from "../watch/useTask";
import { appendNew } from "./merge";
import { loadPage, type Source, sourceKey } from "./pages";

/** The titles of one source, page by page. A new source starts again from its first page. */
export function usePosters(source: Source, locale: string) {
  const { busy, error, detail, run } = useTask();
  const [items, setItems] = useState<CatalogItem[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const page = useRef(0);
  const latest = useRef(source);
  latest.current = source;
  const key = sourceKey(source, locale);

  const load = useCallback(
    async (next: number) => {
      const loaded = await run(() => loadPage(latest.current, next, locale));
      if (!loaded) return;
      page.current = next;
      setItems((shown) => appendNew(next === 1 ? [] : (shown ?? []), loaded.items));
      setHasMore(loaded.hasMore);
    },
    [run, locale],
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` stands for the source
  useEffect(() => {
    page.current = 0; // so `more` after a failure asks for the first page again
    setItems(null);
    setHasMore(false);
    void load(1);
  }, [key, load]);

  const more = useCallback(() => void load(page.current + 1), [load]);
  return { items, hasMore, busy, error, detail, more };
}
