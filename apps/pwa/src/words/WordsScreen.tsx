import { useState } from "react";
import type { Translate } from "../i18n/i18n";
import { ReviewScreen, SavedScreen } from "../lazy/lazy-screens";
import { ProgressSection } from "../stats/ProgressSection";

const PARTS = ["saved", "review", "progress"] as const;
type Part = (typeof PARTS)[number];

/** Mis palabras: what I saved, its review and my progress, as three tabs of one screen. */
export function WordsScreen({ t, locale, lang }: { t: Translate; locale: string; lang: string }) {
  const [part, setPart] = useState<Part>("saved");
  return (
    <div className="screen words">
      <nav className="subtabs" aria-label={t("words.parts")}>
        {PARTS.map((option) => (
          <button
            key={option}
            type="button"
            aria-current={option === part ? "page" : undefined}
            onClick={() => setPart(option)}
          >
            {t(`words.${option}`)}
          </button>
        ))}
      </nav>
      {part === "saved" ? (
        <SavedScreen t={t} />
      ) : part === "review" ? (
        <ReviewScreen t={t} />
      ) : (
        <ProgressSection t={t} locale={locale} lang={lang} />
      )}
    </div>
  );
}
