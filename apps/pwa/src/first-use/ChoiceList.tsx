import type { MessageKey, Translate } from "../i18n/i18n";
import { Icon } from "../ui/Icon";
import { languageLabel } from "../watch/language-name";
import type { LanguageOffer } from "./languages";

function ChoiceRows({
  offers,
  value,
  locale,
  onPick,
}: {
  offers: readonly LanguageOffer[];
  value: string;
  locale: string;
  onPick: (code: string) => void;
}) {
  return (
    <ul className="choices">
      {offers.map(({ code }) => (
        <li key={code}>
          <button type="button" aria-pressed={value === code} onClick={() => onPick(code)}>
            <strong>{languageLabel(locale, code)}</strong>
            {value === code && <Icon name="check" />}
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * One question, big rows; the chosen row is pressed and ticked. The languages that work fully
 * come first under what they get; the limited ones follow under one line that says their limit.
 */
export function LanguageChoices({
  offers,
  value,
  locale,
  onPick,
  fullNote,
  t,
}: {
  offers: readonly LanguageOffer[];
  value: string;
  locale: string;
  onPick: (code: string) => void;
  /** What the languages without a limit get: the heading of the first group, when there are two. */
  fullNote?: MessageKey;
  t: Translate;
}) {
  const full = offers.filter((offer) => offer.limit === null);
  const limited = offers.filter((offer) => offer.limit !== null);
  const limit = limited[0]?.limit;
  return (
    <div className="choice-groups">
      {limit && fullNote && <p className="choice-note">{t(fullNote)}</p>}
      <ChoiceRows offers={full} value={value} locale={locale} onPick={onPick} />
      {limit && (
        <>
          <p className="choice-note">{t(limit)}</p>
          <ChoiceRows offers={limited} value={value} locale={locale} onPick={onPick} />
        </>
      )}
    </div>
  );
}
