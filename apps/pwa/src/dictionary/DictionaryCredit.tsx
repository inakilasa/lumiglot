import { type StudyLang, studyLangOf } from "@lumiglot/nlp";
import type { Translate } from "../i18n/i18n";

const ATTRIBUTION = {
  en: "dictionary.attribution",
  fr: "dictionary.attribution.fr",
  it: "dictionary.attribution.it",
  es: "dictionary.attribution.es",
} as const satisfies Record<StudyLang, string>;
/** Where the forms of the words come from, when not from the list itself. */
const FORMS: Readonly<Partial<Record<StudyLang, { name: string; url: string }>>> = {
  fr: { name: "Lexique", url: "http://www.lexique.org/" },
  it: { name: "Morph-it!", url: "https://docs.sslmit.unibo.it/doku.php?id=resources:morph-it" },
};

/** Where the meanings come from: its licence asks for this wherever they are shown. */
export function DictionaryCredit({ lang, t }: { lang: string; t: Translate }) {
  const studied = studyLangOf(lang) ?? "en";
  const forms = FORMS[studied];
  return (
    <p className="attribution">
      {t(ATTRIBUTION[studied])}{" "}
      <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">
        CC BY-SA 4.0
      </a>
      {studied === "es" ? (
        <>
          {" · "}
          <a href="https://kaikki.org/" target="_blank" rel="noreferrer">
            kaikki.org
          </a>
        </>
      ) : (
        <>
          {" · "}
          <a href="https://freedict.org/" target="_blank" rel="noreferrer">
            FreeDict
          </a>
          {" · "}
          <a href="https://www.wikdict.com/" target="_blank" rel="noreferrer">
            WikDict
          </a>
        </>
      )}
      {forms && (
        <>
          {" · "}
          <a href={forms.url} target="_blank" rel="noreferrer">
            {forms.name}
          </a>
        </>
      )}
      {" · "}
      <a href="https://en.wiktionary.org/" target="_blank" rel="noreferrer">
        Wiktionary
      </a>
    </p>
  );
}
