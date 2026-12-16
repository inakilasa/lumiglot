import { type Selection, selectionText } from "@lumiglot/nlp";
import { useEffect, useRef, useState } from "react";
import type { Translate } from "../i18n/i18n";

export interface FrozenSelection {
  cueIndex: number;
  /** Word offsets in the line: where the selection started and where it ends now. */
  anchor: number;
  focus: number;
}

interface Props {
  line: string;
  lang: string;
  selection: FrozenSelection;
  onSave: (picked: Selection) => Promise<void>;
  onResume: () => void;
  t: Translate;
}

type SaveState = "idle" | "saving" | "saved" | "failed";

/** The frozen word or phrase: save it with its line, or go back to the live subtitles. */
export function WordPanel({ line, lang, selection, onSave, onResume, t }: Props) {
  const picked = selectionText(line, lang, selection.anchor, selection.focus);
  const [state, setState] = useState<SaveState>("idle");
  const saveButton = useRef<HTMLButtonElement>(null);
  const resumeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => saveButton.current?.focus(), []);

  // The parent remounts this panel (key) for each new selection, so a late result only ever
  // updates the panel of the selection it saved.
  const save = async () => {
    setState("saving");
    try {
      await onSave(picked);
      setState("saved");
      resumeButton.current?.focus();
    } catch {
      setState("failed");
    }
  };

  return (
    <section className="word-panel" aria-label={t("player.wordPanel")}>
      <p className="word-title" lang={lang}>
        {picked.text}
      </p>
      <p className="hint">{t("player.phraseHint")}</p>
      <p className="hint">{t("player.dictionarySoon")}</p>
      <div className="actions">
        <button
          type="button"
          ref={saveButton}
          disabled={state === "saving" || state === "saved"}
          onClick={() => void save()}
        >
          {state === "saved" ? t("player.saved") : t(`player.save.${picked.kind}`)}
        </button>
        <button type="button" className="primary" ref={resumeButton} onClick={onResume}>
          {t("player.backToLive")}
        </button>
      </div>
      <p role="status" className="visually-hidden">
        {state === "saved" ? t("player.saved") : ""}
      </p>
      {state === "failed" && <p role="alert">{t("player.saveFailed")}</p>}
    </section>
  );
}
