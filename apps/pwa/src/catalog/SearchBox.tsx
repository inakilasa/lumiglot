import { useEffect, useState } from "react";
import type { Translate } from "../i18n/i18n";
import { Icon } from "../ui/Icon";

const PAUSE_MS = 350;
const MIN_CHARS = 2;

interface Props {
  t: Translate;
  initial: string;
  /** What to look for now; empty: nothing (the catalog shows its rows again). */
  onQuery: (query: string) => void;
}

/** Searches while typing, after a short pause; Enter or the button do it at once. */
export function SearchBox({ t, initial, onQuery }: Props) {
  const [text, setText] = useState(initial);
  const query = text.trim();
  useEffect(() => {
    if (query === "") return onQuery("");
    if (query.length < MIN_CHARS) return;
    const timer = setTimeout(() => onQuery(query), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [query, onQuery]);
  return (
    <search>
      <form
        className="catalog-search"
        onSubmit={(event) => {
          event.preventDefault();
          onQuery(query);
          // The phone's keyboard would hide the results.
          (document.activeElement as HTMLElement | null)?.blur();
        }}
      >
        <input
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          maxLength={200}
          aria-label={t("watch.search.label")}
          placeholder={t("catalog.placeholder")}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <button type="submit" className="round" aria-label={t("watch.search.submit")}>
          <Icon name="search" />
        </button>
      </form>
    </search>
  );
}
