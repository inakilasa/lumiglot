import type { CatalogItem } from "@lumiglot/core";
import { useCallback, useState } from "react";
import type { MessageKey, Translate } from "../i18n/i18n";
import { TaskStatus } from "../watch/TaskStatus";
import { PosterRow } from "./PosterRow";
import type { Row } from "./rows";

interface Props {
  rows: readonly Row[];
  lang: string;
  locale: string;
  t: Translate;
  onPick: (item: CatalogItem) => void;
  onAll: (row: Row) => void;
  onError: (error: MessageKey) => void;
}

/** The front page. When rows fail (no connection), it is said once, with one way to try again. */
export function CatalogRows({ rows, lang, locale, t, onPick, onAll, onError }: Props) {
  const [error, setError] = useState<MessageKey | null>(null);
  const [attempt, setAttempt] = useState(0);
  const failed = useCallback(
    (what: MessageKey) => {
      setError(what);
      onError(what);
    },
    [onError],
  );
  return (
    <>
      {error && (
        <div className="catalog-failed">
          <TaskStatus busy={false} error={error} t={t} />
          <button
            type="button"
            onClick={() => {
              setError(null);
              setAttempt(attempt + 1);
            }}
          >
            {t("catalog.retry")}
          </button>
        </div>
      )}
      {rows.map((row) => (
        <PosterRow
          key={`${row.list.kind ?? "all"}-${row.id}-${attempt}`}
          row={row}
          targetLang={lang}
          locale={locale}
          t={t}
          allLabel={t("catalog.seeAll")}
          onPick={onPick}
          onAll={onAll}
          onError={failed}
        />
      ))}
    </>
  );
}
