import type { Translate } from "../i18n/i18n";

/** Where the meanings come from: its licence asks for this wherever they are shown. */
export function DictionaryCredit({ t }: { t: Translate }) {
  return (
    <p className="attribution">
      {t("dictionary.attribution")}{" "}
      <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">
        CC BY-SA 4.0
      </a>
      {" · "}
      <a href="https://freedict.org/" target="_blank" rel="noreferrer">
        FreeDict
      </a>
      {" · "}
      <a href="https://www.wikdict.com/" target="_blank" rel="noreferrer">
        WikDict
      </a>
      {" · "}
      <a href="https://en.wiktionary.org/" target="_blank" rel="noreferrer">
        Wiktionary
      </a>
    </p>
  );
}
