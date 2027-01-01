import { expressionAt, type LanguagePack, type Selection, selectionText } from "@lumiglot/nlp";
import { useEffect, useRef, useState } from "react";
import { fill } from "../history/fill";
import type { Translate } from "../i18n/i18n";
import { ListenWord } from "../shadow/ListenWord";
import { Icon } from "../ui/Icon";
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
  const expression =
    pack && picked.kind === "word" ? expressionAt(line, selection.anchor, pack) : null;
  const [state, setState] = useState<SaveState>("idle");
  const saveButton = useRef<HTMLButtonElement>(null);
  const resumeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => (saveButton.current ?? resumeButton.current)?.focus(), []);

  // The parent remounts this panel (key) for each new selection, so a late result only ever
  // updates the panel of the selection it saved.
  const save = async (chosen: Selection) => {
    if (!onSave) return;
    setState("saving");
    try {
      await onSave(chosen);
      setState("saved");
      resumeButton.current?.focus();
    } catch {
      setState("failed");
    }
  };

  return (
    <section className="word-panel on-field" aria-label={t("player.wordPanel")}>
      <div className="word-head">
        <p className="word-title" lang={lang}>
          {picked.text}
        </p>
        <ListenWord text={picked.text} lang={lang} t={t} />
        <button
          type="button"
          className="round"
          ref={resumeButton}
          onClick={onResume}
          aria-label={t("player.backToLive")}
        >
          <Icon name="close" />
        </button>
      </div>
      {/* Before the meanings: however many there are, Save stays in one place. */}
      {onSave && (
        <button
          type="button"
          className="primary"
          ref={saveButton}
          disabled={state === "saving" || state === "saved"}
          onClick={() => void save(picked)}
        >
          {state === "saved" ? t("player.saved") : t(`player.save.${picked.kind}`)}
        </button>
      )}
      {onSave && expression && state !== "saved" && (
        <button
          type="button"
          className="save-expression"
          disabled={state === "saving"}
          onClick={() => void save({ text: expression, kind: "phrase" })}
        >
          {fill(t("player.save.expression"), { text: expression })}
        </button>
      )}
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
