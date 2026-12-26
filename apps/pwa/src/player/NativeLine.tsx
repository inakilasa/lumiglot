import type { AutoNativeMode } from "@lumiglot/nlp";
import { useState } from "react";
import type { Translate } from "../i18n/i18n";
import { nativeView } from "./nativeLines";

interface Props {
  text: string;
  lang: string;
  mode: AutoNativeMode;
  t: Translate;
}

/**
 * Native-language line under the current line. Text only. In `blur` and `hidden` modes the
 * text stays out of the accessibility tree (aria-hidden / not rendered) until the learner
 * reveals it with the keyboard-operable button; the parent re-mounts it for every cue.
 */
export function NativeLine({ text, lang, mode, t }: Props) {
  const [revealed, setRevealed] = useState(false);
  const view = nativeView(mode, revealed);
  const toggle = (
    <button
      type="button"
      className="native-toggle"
      aria-expanded={view === "text"}
      onClick={() => setRevealed(view !== "text")}
    >
      {t(view === "text" ? "native.hide" : "native.reveal")}
    </button>
  );
  return (
    <p className="native-line" lang={lang}>
      {view === "text" && <span>{text}</span>}
      {view === "blurred" && (
        <span className="blurred" aria-hidden="true">
          {text}
        </span>
      )}
      {mode !== "always" && toggle}
    </p>
  );
}
