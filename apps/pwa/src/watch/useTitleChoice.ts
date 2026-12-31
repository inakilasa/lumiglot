import type { CatalogDetails, CatalogItem } from "@lumiglot/core";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { loadDetails, type Selection } from "./flow";
import { useTask } from "./useTask";

interface Options {
  /** Already chosen (history, or back from the player). */
  initial: Selection | undefined;
  /** Picked on another screen: its page opens at once. */
  pick: CatalogItem | undefined;
  locale: string;
}

/**
 * From the catalog to one title. The catalog stays as it was under the title's page: going back
 * finds the same search, the same place and the focus on the same poster.
 */
export function useTitleChoice({ initial, pick, locale }: Options) {
  const [details, setDetails] = useState<CatalogDetails | null>(initial?.details ?? null);
  const [selection, setSelection] = useState<Selection | null>(initial ?? null);
  // The title just picked: its page opens with what the catalog already said about it.
  const [opening, setOpening] = useState<CatalogItem | null>(pick ?? null);
  const [browsing, setBrowsing] = useState(!initial && !pick);
  const { busy, error, detail, run } = useTask();
  const shown = details ?? opening;
  const from = useRef<{ top: number; poster: Element | null }>({ top: 0, poster: null });

  const pickTitle = async (item: CatalogItem) => {
    if (browsing) from.current = { top: window.scrollY, poster: document.activeElement };
    setOpening(item);
    const loaded = await run(() => loadDetails(item, locale));
    if (loaded) setDetails(loaded);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: only the title given at the start
  useEffect(() => {
    if (pick) void pickTitle(pick);
  }, []);

  const wasShown = useRef(shown !== null);
  useLayoutEffect(() => {
    if (shown === null && wasShown.current) {
      const { top, poster } = from.current;
      const target = poster?.matches(".poster") ? poster : document.getElementById("watch-title");
      (target as HTMLElement | null)?.focus({ preventScroll: true });
      window.scrollTo(0, top);
    }
    wasShown.current = shown !== null;
  }, [shown]);

  const restart = () => {
    void run(async () => undefined); // a title still loading is no longer wanted
    setOpening(null);
    setDetails(null);
    setSelection(null);
    setBrowsing(true);
  };
  return {
    shown,
    loaded: details !== null,
    selection,
    select: setSelection,
    browsing,
    pickTitle,
    restart,
    task: { busy, error, detail },
  };
}
