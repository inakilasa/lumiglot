import type { Translate } from "../i18n/i18n";
import { languageName } from "../watch/language-name";
import type { LanguageOffer } from "./languages";

/** One question, big rows; the chosen row is pressed. Each language says its limit, if any. */
export function LanguageChoices({
  offers,
  value,
  locale,
  onPick,
  t,
}: {
  offers: readonly LanguageOffer[];
  value: string;
  locale: string;
  onPick: (code: string) => void;
  t: Translate;
}) {
  return (
    <ul className="choices">
      {offers.map(({ code, limit }) => (
        <li key={code}>
          <button type="button" aria-pressed={value === code} onClick={() => onPick(code)}>
            <span>
              <strong>{languageName(locale, code)}</strong>
              {limit && <span className="choice-note">{t(limit)}</span>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
