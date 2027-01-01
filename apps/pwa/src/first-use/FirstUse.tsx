import { CEFR_LEVELS, type Profile } from "@lumiglot/core";
import type { FilmColour } from "@lumiglot/ui";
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

/**
 * What a newcomer starts with (redesign brief, simple mode): the line in big type with the hard
 * words translated, no previous line, and their own language shown without a tap when they pick
 * "+ My language". Only set at the end of the first use: nobody who already uses the app passes it.
 */
export const NEWCOMER_DISPLAY = {
  subtitleMode: "hardWords",
  nativeMode: "always",
  previousLine: false,
} as const;

type Step = "target" | "native" | "level" | "test";

/** Each question has its own colour, so a new one is seen at once. */
const STEP_COLOURS: Record<Exclude<Step, "test">, FilmColour> = {
  target: "blue",
  native: "green",
  level: "pink",
};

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
  // Skipping before picking a language keeps the defaults (they follow the interface language).
  const [picked, setPicked] = useState(false);
  const [nativePicked, setNativePicked] = useState(false);
  const changeLocale = (next: Locale) => {
    onLocale(next);
    if (nativePicked || !natives.some((offer) => offer.code === next)) return;
    setNative(next);
    setPicked(true);
  };
  const languages = { targetLang: target, nativeLang: nativeOk };
  const finish = (cefr = profile.cefr, skipped = false) =>
    onFinish({
      ...(skipped && !picked ? {} : languages),
      cefr,
      display: { ...profile.display, ...NEWCOMER_DISPLAY },
    });

  if (step === "test")
    return (
      <PlacementScreen
        profile={profile}
        lang={target}
        locale={locale}
        // With its language: a level saved here must not become that of another one.
        onProfile={(patch) => onProfile({ ...languages, ...patch })}
        t={t}
        onDone={{ label: "firstUse.toFilm", run: () => finish(undefined) }}
      />
    );
  const index = ["target", "native", "level"].indexOf(step) + 1;
  return (
    <section
      className="screen first-use on-field"
      data-film={STEP_COLOURS[step]}
      aria-labelledby="first-use-title"
    >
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
            onPick={(code) => {
              setPicked(true);
              setTarget(code);
            }}
            fullNote="firstUse.target.full"
            t={t}
          />
          <LanguageSwitcher locale={locale} onChange={changeLocale} t={t} />
        </>
      )}
      {step === "native" && (
        <LanguageChoices
          offers={natives}
          value={nativeOk}
          locale={locale}
          onPick={(code) => {
            setPicked(true);
            setNativePicked(true);
            setNative(code);
          }}
          fullNote="firstUse.native.full"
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
        <button type="button" className="quiet" onClick={() => finish(undefined, true)}>
          {t("firstUse.skip")}
        </button>
      </div>
    </section>
  );
}
