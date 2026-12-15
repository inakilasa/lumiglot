import { useEffect, useMemo, useState } from "react";
import { createTranslator, type Locale, pickLocale, type Translate } from "./i18n";

export function useI18n(): { locale: Locale; setLocale: (locale: Locale) => void; t: Translate } {
  const [locale, setLocale] = useState<Locale>(() => pickLocale(navigator.languages));
  const t = useMemo(() => createTranslator(locale), [locale]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = t("app.title");
  }, [locale, t]);

  return { locale, setLocale, t };
}
