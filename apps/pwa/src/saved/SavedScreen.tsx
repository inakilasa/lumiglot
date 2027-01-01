import { formatClock, type SavedItem } from "@lumiglot/core";
import { savedItemsToAnkiCsv, savedItemsToApkg } from "@lumiglot/srs";
import { filmColour } from "@lumiglot/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { studyDb } from "../data/db";
import type { Translate } from "../i18n/i18n";
import { ShadowPractice } from "../shadow/ShadowPractice";
import { BetaTag } from "../ui/BetaTag";
import { useUiMode } from "../ui-mode/UiModeContext";
import { ImportWords } from "./ImportWords";
import { listSaved, removeSaved } from "./store";

/** Words and phrases saved while watching, newest first, each with its line and where it came from. */
export function SavedScreen({ t }: { t: Translate }) {
  const [items, setItems] = useState<SavedItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  /** The saved line being practised aloud (M9-T1), by id (a reload cannot swap the line). */
  const [practising, setPractising] = useState<string | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const { show } = useUiMode();

  const refresh = useCallback(async () => {
    try {
      setItems(await listSaved(studyDb()));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    if (practising !== null) return;
    titleRef.current?.focus();
    void refresh();
  }, [refresh, practising]);

  const remove = async (id: string) => {
    try {
      await removeSaved(studyDb(), id);
      await refresh();
    } catch {
      setFailed(true);
    }
  };

  const download = (blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  const exportAnki = () => {
    if (items === null || items.length === 0) return;
    download(
      new Blob([savedItemsToAnkiCsv(items)], { type: "text/plain;charset=utf-8" }),
      "lumiglot-anki.txt",
    );
  };

  const exportApkg = () => {
    if (items === null || items.length === 0) return;
    download(
      new Blob([savedItemsToApkg(items, Date.now())], { type: "application/octet-stream" }),
      "lumiglot.apkg",
    );
  };

  const practiseAt = items?.findIndex((item) => item.id === practising) ?? -1;
  if (items && practiseAt >= 0) {
    return (
      <ShadowPractice
        items={items}
        index={practiseAt}
        onIndex={(index) => setPractising(items[index]?.id ?? null)}
        onClose={() => setPractising(null)}
        t={t}
      />
    );
  }

  return (
    <section className="screen saved" aria-labelledby="saved-title">
      <h2 id="saved-title" ref={titleRef} tabIndex={-1}>
        {t("saved.title")}
      </h2>
      {failed && <p role="alert">{t("saved.storageError")}</p>}
      {items?.length === 0 && <p className="hint">{t("saved.empty")}</p>}
      <ul className="saved-list">
        {items?.map((item) => (
          <li key={item.id} data-film={filmColour(item.titleRef?.title)}>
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
            <div className="actions">
              {show("shadowing") && (
                <button
                  type="button"
                  className="quiet"
                  aria-label={`${t("shadow.open")}: ${item.text} (${t("beta.tag")})`}
                  onClick={() => setPractising(item.id)}
                >
                  {t("shadow.open")}
                  <BetaTag t={t} />
                </button>
              )}
              <button
                type="button"
                className="quiet"
                aria-label={`${t("saved.removeShort")}: ${item.text}`}
                onClick={() => void remove(item.id)}
              >
                {t("saved.removeShort")}
              </button>
            </div>
          </li>
        ))}
      </ul>
      <ImportWords t={t} onDone={() => void refresh()} />
      {items !== null && items.length > 0 && show("ankiExport") && (
        <>
          <button type="button" onClick={exportApkg}>
            {t("saved.exportApkg")}
          </button>
          <button type="button" onClick={exportAnki}>
            {t("saved.exportAnki")}
          </button>
          <p className="hint">{t("saved.exportAnkiHelp")}</p>
        </>
      )}
    </section>
  );
}
