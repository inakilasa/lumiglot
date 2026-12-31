import { useCallback, useEffect, useMemo, useState } from "react";
import { createTranslator, type Locale, type Translate } from "./i18n";
import { initialLocale, readStoredLocale, storeLocale } from "./stored-locale";

export function useI18n(): { locale: Locale; setLocale: (locale: Locale) => void; t: Translate } {
  const [locale, setPicked] = useState<Locale>(() =>
    initialLocale(readStoredLocale(), navigator.languages),
  );
  const setLocale = useCallback((picked: Locale) => {
    storeLocale(picked);
    setPicked(picked);
  }, []);
  const t = useMemo(() => createTranslator(locale), [locale]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = t("app.title");
  }, [locale, t]);

  return { locale, setLocale, t };
}
