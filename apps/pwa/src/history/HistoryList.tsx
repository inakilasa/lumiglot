import type { HistoryEntry } from "@lumiglot/core";
import { useEffect, useRef, useState } from "react";
import type { Translate } from "../i18n/i18n";
import type { Selection } from "../watch/flow";
import { HistoryItem } from "./HistoryItem";
import { useHistory } from "./useHistory";

interface Props {
  t: Translate;
  locale: string;
  /** Entries visible before "show all"; a short list on the home screen. */
  visible: number;
  /** Show the empty-state text and the "clear" button (the watch screen); home hides when empty. */
  full: boolean;
  onOpen: (entry: HistoryEntry, positionMs?: number) => void;
  onNext: (selection: Selection, lang: string) => void;
  onSeeAll?: () => void;
}

const fill = (text: string, values: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");

/** "Recently watched": most recent first, a few visible, removable with undo, clearable with a confirmation. */
export function HistoryList({ t, locale, visible, full, onOpen, onNext, onSeeAll }: Props) {
  const { entries, removed, remove, undo, clear } = useHistory();
  const [all, setAll] = useState(false);
  const [asking, setAsking] = useState(false);
  const root = useRef<HTMLElement>(null);
  const focusAt = useRef<number | null>(null);
  const [now] = useState(() => Date.now());

  // After a removal focus lands on the item that took its place, else on the heading.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once per list change
  useEffect(() => {
    const index = focusAt.current;
    if (index === null) return;
    focusAt.current = null;
    const buttons = root.current?.querySelectorAll<HTMLElement>(".history-open");
    const target = buttons?.[Math.min(index, (buttons?.length ?? 0) - 1)];
    (target ?? root.current?.querySelector<HTMLElement>("h3"))?.focus();
  }, [entries]);

  if (!entries) return null;
  if (!full && entries.length === 0) return null;
  const shown = all ? entries : entries.slice(0, visible);
  const removeAt = (entry: HistoryEntry) => {
    focusAt.current = entries.indexOf(entry);
    void remove(entry);
  };

  return (
    <section className="history" ref={root} aria-labelledby="history-title">
      <h3 id="history-title" tabIndex={-1}>
        {t("history.title")}
      </h3>
      {entries.length === 0 && <p className="hint">{t("history.empty")}</p>}
      {entries.length > 0 && (
        <ul className="history-list" aria-label={t("history.listLabel")}>
          {shown.map((entry) => (
            <HistoryItem
              key={entry.id}
              entry={entry}
              t={t}
              locale={locale}
              now={now}
              onOpen={onOpen}
              onNext={onNext}
              onRemove={removeAt}
            />
          ))}
        </ul>
      )}
      <p role="status" className="hint history-status">
        {removed ? fill(t("history.removed"), { title: removed.title }) : ""}
        {removed && (
          <button type="button" onClick={() => void undo()}>
            {t("history.undo")}
          </button>
        )}
      </p>
      {entries.length > visible && !onSeeAll && (
        <button type="button" onClick={() => setAll(!all)} aria-expanded={all}>
          {all ? t("history.less") : fill(t("history.more"), { n: String(entries.length) })}
        </button>
      )}
      {entries.length > visible && onSeeAll && (
        <button type="button" onClick={onSeeAll}>
          {t("history.seeAll")}
        </button>
      )}
      {full && entries.length > 0 && !asking && (
        <button type="button" onClick={() => setAsking(true)}>
          {t("history.clear")}
        </button>
      )}
      {asking && (
        <div role="alertdialog" aria-label={t("history.clear")} className="history-confirm">
          <p>{t("history.clearAsk")}</p>
          <button
            type="button"
            onClick={() => {
              setAsking(false);
              focusAt.current = 0;
              void clear();
            }}
          >
            {t("history.clearYes")}
          </button>
          <button type="button" onClick={() => setAsking(false)}>
            {t("history.clearNo")}
          </button>
        </div>
      )}
    </section>
  );
}
