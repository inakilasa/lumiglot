import { formatClock, type SavedItem } from "@lumiglot/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { studyDb } from "../data/db";
import type { Translate } from "../i18n/i18n";
import { listSaved, removeSaved } from "./store";

/** Words and phrases saved while watching, newest first, each with its line and where it came from. */
export function SavedScreen({ t }: { t: Translate }) {
  const [items, setItems] = useState<SavedItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);

  const refresh = useCallback(async () => {
    try {
      setItems(await listSaved(studyDb()));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    titleRef.current?.focus();
    void refresh();
  }, [refresh]);

  const remove = async (id: string) => {
    try {
      await removeSaved(studyDb(), id);
      await refresh();
    } catch {
      setFailed(true);
    }
  };

  return (
    <section className="saved" aria-labelledby="saved-title">
      <h2 id="saved-title" ref={titleRef} tabIndex={-1}>
        {t("saved.title")}
      </h2>
      {failed && <p role="alert">{t("saved.storageError")}</p>}
      {items?.length === 0 && <p className="hint">{t("saved.empty")}</p>}
      <ul className="saved-list">
        {items?.map((item) => (
          <li key={item.id}>
            <p className="saved-text" lang={item.lang}>
              {item.text}
            </p>
            <p className="saved-sentence" lang={item.lang}>
              {item.sentence}
            </p>
            <p className="hint">
              {[
                item.titleRef?.title,
                item.timestampMs === undefined ? undefined : formatClock(item.timestampMs),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <button
              type="button"
              aria-label={`${t("saved.removeShort")}: ${item.text}`}
              onClick={() => void remove(item.id)}
            >
              {t("saved.removeShort")}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
