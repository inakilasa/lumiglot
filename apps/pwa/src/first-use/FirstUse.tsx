import { CEFR_LEVELS, type Profile } from "@lumiglot/core";
import { useEffect, useRef, useState } from "react";
import type { ProfilePatch } from "../data/profile";
import type { Locale, Translate } from "../i18n/i18n";
import { LanguageSwitcher } from "../LanguageSwitcher";
import { PlacementScreen } from "../placement/PlacementScreen";
import { LanguageChoices } from "./ChoiceList";
import { hasLevelTest, nativeOffersFor, TARGET_OFFERS } from "./languages";

interface Props {
  profile: Profile;
  locale: Locale;
  onLocale: (locale: Locale) => void;
  onProfile: (patch: ProfilePatch) => void;
  /** Done (or skipped): the person goes on to choose a film. */
  onFinish: (patch: ProfilePatch) => void;
  t: Translate;
}

type Step = "target" | "native" | "level" | "test";

/** First use: the language I learn, my language, my level; then choosing a film (Ver). */
export function FirstUse({ profile, locale, onLocale, onProfile, onFinish, t }: Props) {
  const [step, setStep] = useState<Step>("target");
  const [target, setTarget] = useState(profile.targetLang);
  const natives = nativeOffersFor(target);
  const [native, setNative] = useState(profile.nativeLang);
  const nativeOk = natives.some((offer) => offer.code === native)
    ? native
    : (natives[0]?.code ?? "es");
  const heading = useRef<HTMLHeadingElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: each new step moves focus to its question
  useEffect(() => heading.current?.focus(), [step]);
  // A newcomer sees only the line itself: the previous line is an advanced option (off).
  const finish = (cefr = profile.cefr) =>
    onFinish({
      targetLang: target,
      nativeLang: nativeOk,
      cefr,
      display: { ...profile.display, previousLine: false },
    });

  if (step === "test")
    return (
      <PlacementScreen
        profile={profile}
        onProfile={onProfile}
        t={t}
        onDone={{ label: "firstUse.toFilm", run: () => finish(undefined) }}
      />
    );
  const index = ["target", "native", "level"].indexOf(step) + 1;
  return (
    <section className="screen first-use" aria-labelledby="first-use-title">
      <p className="steps-count">
        {t("firstUse.step")} {index} / 3
      </p>
      <h2 id="first-use-title" ref={heading} tabIndex={-1}>
        {t(`firstUse.${step}.title`)}
      </h2>
      {step === "target" && (
        <>
          <LanguageChoices
            offers={TARGET_OFFERS}
            value={target}
            locale={locale}
            onPick={setTarget}
            t={t}
          />
          <LanguageSwitcher locale={locale} onChange={onLocale} t={t} />
        </>
      )}
      {step === "native" && (
        <LanguageChoices
          offers={natives}
          value={nativeOk}
          locale={locale}
          onPick={setNative}
          t={t}
        />
      )}
      {step === "level" && (
        <>
          <p className="hint">{t("firstUse.level.help")}</p>
          <ul className="choices">
            {CEFR_LEVELS.map((level) => (
              <li key={level}>
                <button
                  type="button"
                  aria-pressed={profile.cefr === level}
                  onClick={() => finish(level)}
                >
                  <span>
                    <strong>{level}</strong>
                    <span className="choice-note">{t(`firstUse.level.${level}`)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {hasLevelTest(target) && (
            <button type="button" onClick={() => setStep("test")}>
              {t("firstUse.level.test")}
            </button>
          )}
        </>
      )}
      <div className="first-use-nav">
        {step !== "level" && (
          <button
            type="button"
            className="primary"
            onClick={() => setStep(step === "target" ? "native" : "level")}
          >
            {t("firstUse.next")}
          </button>
        )}
        {step !== "target" && (
          <button type="button" onClick={() => setStep(step === "level" ? "native" : "target")}>
            {t("firstUse.back")}
          </button>
        )}
        <button type="button" className="quiet" onClick={() => finish()}>
          {t("firstUse.skip")}
        </button>
      </div>
    </section>
  );
}
