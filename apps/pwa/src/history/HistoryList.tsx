import type { HistoryEntry } from "@lumiglot/core";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { sameFilm } from "../app/film-colour";
import type { Translate } from "../i18n/i18n";
import type { Selection } from "../watch/flow";
import { ClearConfirm } from "./ClearConfirm";
import { HistoryFooter } from "./HistoryFooter";
import { HistoryItem } from "./HistoryItem";
import { HistoryStatus } from "./HistoryStatus";
import type { OpenFilm } from "./open-film";
import { useFocusAfterRemoval } from "./useFocusAfterRemoval";
import { useHistory } from "./useHistory";
import { useMissingPosters } from "./useMissingPosters";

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
  /** Tells whether there is nothing to continue (a newcomer). */
  onEmpty?: (empty: boolean) => void;
  /** The film open now: its cover shows where it is and goes back to it, without opening it again. */
  openFilm?: OpenFilm | null;
}

/** "Recently watched": most recent first, a few visible, removable with undo, clearable with a confirmation. */
export function HistoryList({
  t,
  locale,
  visible,
  full,
  onOpen,
  onNext,
  onSeeAll,
  onEmpty,
  openFilm,
}: Props) {
  const { entries, reload, removed, remove, undo, clear } = useHistory();
  const [all, setAll] = useState(false);
  const [asking, setAsking] = useState(false);
  // A newcomer sees no empty list at all; the empty text answers only "Clear the list".
  const [cleared, setCleared] = useState(false);
  const root = useRef<HTMLElement>(null);
  const [now] = useState(() => Date.now());

  const empty = entries?.length === 0 && !removed && !cleared;
  useEffect(() => onEmpty?.(empty), [empty, onEmpty]);
  const first = entries?.[0];
  const open = openFilm && first && sameFilm(first.title, openFilm.title) ? openFilm : null;
  const isOpen = open !== null;
  const onCover = openFilm?.onCover;
  // Before painting: the film bar never shows for an instant beside the cover.
  useLayoutEffect(() => {
    onCover?.(isOpen);
    return () => onCover?.(false);
  }, [isOpen, onCover]);
  const focusAt = useFocusAfterRemoval(root, entries);
  const shown = (all ? entries : entries?.slice(0, visible)) ?? [];
  useMissingPosters(shown, locale, reload);
  if (!entries) return null;
  if (entries.length === 0 && !removed && !(full && cleared)) return null;
  const removeAt = (entry: HistoryEntry) => {
    focusAt.current = entries.indexOf(entry);
    void remove(entry);
  };

  // Under the app's h1 on Home it is an h2; on Watch it sits under that screen's own h2.
  const Heading = full ? "h3" : "h2";
  return (
    <section className="history" ref={root} aria-labelledby="history-title">
      <Heading id="history-title" tabIndex={-1}>
        {t("history.title")}
      </Heading>
      {entries.length === 0 && <p className="hint">{t("history.empty")}</p>}
      {entries.length > 0 && (
        <ul className="history-list" aria-label={t("history.listLabel")}>
          {shown.map((entry, index) => (
            <HistoryItem
              key={entry.id}
              entry={entry}
              cover={index === 0}
              openFilm={index === 0 ? open : null}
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
      <HistoryStatus removed={removed} t={t} onUndo={() => void undo()} />
      <HistoryFooter
        t={t}
        total={entries.length}
        visible={visible}
        all={all}
        canClear={full && entries.length > 0 && !asking}
        onToggleAll={() => setAll(!all)}
        onClear={() => setAsking(true)}
        {...(onSeeAll ? { onSeeAll } : {})}
      />
      {asking && (
        <ClearConfirm
          t={t}
          onYes={() => {
            setAsking(false);
            setCleared(true);
            focusAt.current = 0;
            void clear();
          }}
          onNo={() => setAsking(false)}
        />
      )}
    </section>
  );
}
