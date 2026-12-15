import { useI18n } from "./i18n/useI18n";
import { LanguageSwitcher } from "./LanguageSwitcher";

export function App() {
  const { locale, setLocale, t } = useI18n();
  return (
    <main className="shell">
      <h1>{t("app.title")}</h1>
      <p className="tagline">{t("app.tagline")}</p>
      <p className="status">{t("app.status")}</p>
      <LanguageSwitcher locale={locale} onChange={setLocale} t={t} />
    </main>
  );
}
