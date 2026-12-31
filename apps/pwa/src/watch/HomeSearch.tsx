import { useState } from "react";
import type { Translate } from "../i18n/i18n";
import { Icon } from "../ui/Icon";

interface Props {
  t: Translate;
  /** The catalog answers on its own screen; without text it opens as it is. */
  onSearch: (query: string) => void;
}

/** The catalog's search, at hand on Watch. */
export function HomeSearch({ t, onSearch }: Props) {
  const [text, setText] = useState("");
  return (
    <search>
      <form
        className="catalog-search"
        onSubmit={(event) => {
          event.preventDefault();
          onSearch(text.trim());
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
