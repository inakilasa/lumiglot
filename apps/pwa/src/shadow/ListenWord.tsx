import type { Translate } from "../i18n/i18n";
import { Icon } from "../ui/Icon";
import { useModelVoice } from "./useModelVoice";

/** Says a word with the system voice. Absent when this device has no voice of its own for the language. */
export function ListenWord({ text, lang, t }: { text: string; lang: string; t: Translate }) {
  const { choice, speak } = useModelVoice(lang);
  if (choice.kind !== "local") return null;
  return (
    <button
      type="button"
      className="round"
      aria-label={t("word.listen")}
      onClick={() => speak(text)}
    >
      <Icon name="sound" />
    </button>
  );
}
