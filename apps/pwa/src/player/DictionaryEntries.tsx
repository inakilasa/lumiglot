import type { LanguagePack } from "@lumiglot/nlp";
import { useMemo } from "react";
import { lookupSelection } from "../dictionary/entries";
import { useDictionary } from "../dictionary/useDictionary";
import type { Translate } from "../i18n/i18n";

interface Props {
  line: string;
  lang: string;
  pack: LanguagePack | null;
  from: number;
  to: number;
  /** Native language of the learner; the bundled glosses are Spanish. */
  nativeLang: string;
  t: Translate;
}

const GLOSS_LANG = "es";

/** Part of speech in the interface language; parts we have no label for show as the file has them. */
function posLabel(pos: string, t: Translate): string {
  switch (pos) {
    case "n":
      return t("dictionary.pos.n");
    case "v":
      return t("dictionary.pos.v");
    case "adj":
      return t("dictionary.pos.adj");
    case "adv":
      return t("dictionary.pos.adv");
    case "prep":
      return t("dictionary.pos.prep");
    case "conj":
      return t("dictionary.pos.conj");
    case "pron":
      return t("dictionary.pos.pron");
    case "det":
      return t("dictionary.pos.det");
    case "intj":
      return t("dictionary.pos.intj");
    default:
      return pos;
  }
}

/** Dictionary entries for the selection. Glosses are untrusted data: rendered as text only. */
export function DictionaryEntries({ line, lang, pack, from, to, nativeLang, t }: Props) {
  const state = useDictionary(lang);
  const results = useMemo(
    () =>
      state.status === "ready" && pack !== null
        ? lookupSelection(state.dictionary, pack, line, from, to)
        : [],
    [state, pack, line, from, to],
  );

  if (state.status === "unavailable") return <p className="hint">{t("dictionary.unavailable")}</p>;
  if (state.status === "failed") return <p role="alert">{t("dictionary.failed")}</p>;
  if (state.status === "loading" || pack === null) {
    return <p className="hint">{t("dictionary.loading")}</p>;
  }
  const otherLanguage = nativeLang.split("-")[0] !== GLOSS_LANG;
  return (
    <div className="dictionary">
      {otherLanguage && <p className="hint">{t("dictionary.noNative")}</p>}
      {results.length === 0 && <p className="hint">{t("dictionary.notFound")}</p>}
      {results.map((result) => (
        <article key={`${result.kind}:${result.term}`} className="dictionary-entry">
          <h3 lang={lang}>
            {result.term}
            {result.kind === "expression" && (
              <span className="hint"> · {t("dictionary.expression")}</span>
            )}
          </h3>
          <ul>
            {result.senses.map(([pos, glosses, defs], position) => (
              <li key={`${position}:${pos}`}>
                <span className="pos">{posLabel(pos, t)}</span>{" "}
                <span lang={GLOSS_LANG}>{glosses.join(", ")}</span>
                {defs.map((definition, defIndex) => (
                  <span key={`${defIndex}:${definition}`} className="hint" lang={lang}>
                    {glosses.length > 0 ? " — " : ""}
                    {definition}
                  </span>
                ))}
              </li>
            ))}
          </ul>
        </article>
      ))}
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
    </div>
  );
}
