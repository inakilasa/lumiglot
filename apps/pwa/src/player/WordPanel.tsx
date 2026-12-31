import { type LanguagePack, type Selection, selectionText } from "@lumiglot/nlp";
import { useEffect, useRef, useState } from "react";
import type { Translate } from "../i18n/i18n";
import { DictionaryEntries } from "./DictionaryEntries";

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
  /** Language pack for lemmas and expressions; null until its frequency list has loaded. */
  pack: LanguagePack | null;
  nativeLang: string;
  /** Absent = look-up only: no save button. */
  onSave?: ((picked: Selection) => Promise<void>) | undefined;
  onResume: () => void;
  t: Translate;
}

type SaveState = "idle" | "saving" | "saved" | "failed";

/** The frozen word or phrase: save it with its line, or go back to the live subtitles. */
export function WordPanel({ line, lang, selection, pack, nativeLang, onSave, onResume, t }: Props) {
  const picked = selectionText(line, lang, selection.anchor, selection.focus);
  const [state, setState] = useState<SaveState>("idle");
  const saveButton = useRef<HTMLButtonElement>(null);
  const resumeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => (saveButton.current ?? resumeButton.current)?.focus(), []);

  // The parent remounts this panel (key) for each new selection, so a late result only ever
  // updates the panel of the selection it saved.
  const save = async () => {
    if (!onSave) return;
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
      {/* Before the meanings: however many there are, Save and the way back stay in one place. */}
      <div className="actions">
        {onSave && (
          <button
            type="button"
            ref={saveButton}
            disabled={state === "saving" || state === "saved"}
            onClick={() => void save()}
          >
            {state === "saved" ? t("player.saved") : t(`player.save.${picked.kind}`)}
          </button>
        )}
        <button type="button" className="primary" ref={resumeButton} onClick={onResume}>
          {t("player.backToLive")}
        </button>
      </div>
      <p role="status" className="visually-hidden">
        {state === "saved" ? t("player.saved") : ""}
      </p>
      {state === "failed" && <p role="alert">{t("player.saveFailed")}</p>}
      <DictionaryEntries
        line={line}
        lang={lang}
        pack={pack}
        from={selection.anchor}
        to={selection.focus}
        nativeLang={nativeLang}
        t={t}
      />
      <p className="hint">{t("player.phraseHint")}</p>
    </section>
  );
}
