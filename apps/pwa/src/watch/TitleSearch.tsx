import type { CatalogItem } from "@lumiglot/core";
import { useEffect, useState } from "react";
import type { Translate } from "../i18n/i18n";
import { searchTitles } from "./flow";
import { TaskStatus } from "./TaskStatus";
import { useTask } from "./useTask";

interface Props {
  t: Translate;
  /** True while the parent loads the picked title: avoids two competing picks. */
  disabled: boolean;
  onPick: (item: CatalogItem) => void;
  /** Searched at once when given (a title another source named). */
  initialQuery?: string;
}

export function TitleSearch({ t, disabled, onPick, initialQuery }: Props) {
  const [query, setQuery] = useState(initialQuery ?? "");
  const [results, setResults] = useState<CatalogItem[] | null>(null);
  const { busy, error, detail, run } = useTask();

  const searchFor = async (text: string) => {
    const found = await run(() => searchTitles(text));
    if (found) setResults(found);
  };
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    await searchFor(query);
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: only the first given text is searched
  useEffect(() => {
    if (initialQuery?.trim()) void searchFor(initialQuery);
  }, []);

  return (
    <div className="step">
      <form className="search" onSubmit={submit}>
        <label htmlFor="title-query">{t("watch.search.label")}</label>
        <div className="actions">
          <input id="title-query" value={query} onChange={(e) => setQuery(e.target.value)} />
          <button type="submit" disabled={busy || !query.trim()}>
            {t("watch.search.submit")}
          </button>
        </div>
      </form>
      <TaskStatus busy={busy} error={error} detail={detail} t={t} />
      {results?.length === 0 && <p className="hint">{t("watch.search.none")}</p>}
      <ul className="choices">
        {results?.map((item) => (
          <li key={`${item.kind}:${item.id}`}>
            <button type="button" disabled={disabled} onClick={() => onPick(item)}>
              {item.title}
              {item.year ? ` (${item.year})` : ""} ·{" "}
              {t(item.kind === "movie" ? "watch.kind.movie" : "watch.kind.series")}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
