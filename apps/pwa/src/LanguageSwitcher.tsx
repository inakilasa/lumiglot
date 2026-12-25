import { LOCALES, type Locale, type Translate } from "./i18n/i18n";

interface Props {
  locale: Locale;
  onChange: (locale: Locale) => void;
  t: Translate;
}

export function LanguageSwitcher({ locale, onChange, t }: Props) {
  return (
    <fieldset className="language-switcher">
      <legend>{t("language.label")}</legend>
      {LOCALES.map((option) => (
        <button
          key={option}
          type="button"
          lang={option} // each name is written in its own language (WCAG 3.1.2)
          aria-pressed={option === locale}
          onClick={() => onChange(option)}
        >
          {t(`language.${option}`)}
        </button>
      ))}
    </fieldset>
  );
}
