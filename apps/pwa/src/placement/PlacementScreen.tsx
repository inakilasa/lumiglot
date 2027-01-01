import type { Profile } from "@lumiglot/core";
import {
  buildPlacementItems,
  type PlacementItem,
  type PlacementResult,
  scorePlacement,
} from "@lumiglot/nlp";
import { useEffect, useRef, useState } from "react";
import { studyDb } from "../data/db";
import type { ProfilePatch } from "../data/profile";
import { fill } from "../history/fill";
import type { MessageKey, Translate } from "../i18n/i18n";
import { useLanguagePack } from "../player/useLanguagePack";
import { languageName } from "../watch/language-name";
import { savePlacementEvidence } from "./store";

interface Props {
  profile: Profile;
  /** The language tested: one with its own words (`hasLevelTest`). */
  lang: string;
  locale: string;
  onProfile: (patch: ProfilePatch) => void;
  t: Translate;
  /** Where to go after the test (first use: on to choosing a film; Settings: back). */
  onDone?: { label: MessageKey; run: () => void };
}

type Phase = "intro" | "asking" | "done";

/** ~3 minute yes/no vocabulary test; the result sets the CEFR level and seeds the known-word model. */
export function PlacementScreen({ profile, lang, locale, onProfile, t, onDone }: Props) {
  const words = useLanguagePack(lang);
  const [phase, setPhase] = useState<Phase>("intro");
  const [items, setItems] = useState<PlacementItem[]>([]);
  const [answers, setAnswers] = useState<boolean[]>([]);
  const [result, setResult] = useState<PlacementResult | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), []);

  const start = () => {
    if (words === null) return;
    setItems(buildPlacementItems(words.pack, [...words.frequency.keys()], Date.now()));
    setAnswers([]);
    setResult(null);
    setSaveFailed(false);
    setPhase("asking");
  };

  const answer = (known: boolean) => {
    if (phase !== "asking" || answers.length >= items.length) return;
    const next = [...answers, known];
    setAnswers(next);
    if (next.length < items.length) return;
    setResult(scorePlacement(items, next));
    setPhase("done");
    savePlacementEvidence(studyDb(), lang, items, next).catch(() => setSaveFailed(true));
  };

  const current = items[answers.length];
  return (
    <section className="screen placement" aria-labelledby="placement-title">
      <h2 id="placement-title" ref={headingRef} tabIndex={-1}>
        {t("placement.title")}
      </h2>
      {phase === "intro" && (
        <>
          <p>{fill(t("placement.intro"), { lang: languageName(locale, lang) })}</p>
          <button type="button" className="primary" disabled={words === null} onClick={start}>
            {t("placement.start")}
          </button>
        </>
      )}
      {phase === "asking" && current !== undefined && (
        <div className="flash on-field" data-film="teal">
          <p className="status" aria-live="polite">
            {answers.length + 1} / {items.length}
          </p>
          <p className="placement-word" lang={lang}>
            {current.word}
          </p>
          <div className="placement-answers">
            <button type="button" onClick={() => answer(true)}>
              {t("placement.know")}
            </button>
            <button type="button" onClick={() => answer(false)}>
              {t("placement.dontKnow")}
            </button>
          </div>
        </div>
      )}
      {phase === "done" && result !== null && (
        <>
          <p role="status">
            {t("placement.result")} {result.level}
          </p>
          {result.falseClaimRate >= 0.5 && <p className="hint">{t("placement.falseClaims")}</p>}
          {saveFailed && <p role="alert">{t("placement.saveFailed")}</p>}
          <p>
            {t("placement.current")} {profile.cefr}
          </p>
          <div className="placement-answers">
            {profile.cefr !== result.level && (
              <button type="button" onClick={() => onProfile({ cefr: result.level })}>
                {t("placement.useLevel")} {result.level}
              </button>
            )}
            <button type="button" onClick={start}>
              {t("placement.again")}
            </button>
          </div>
        </>
      )}
      {onDone && (
        <button
          type="button"
          className={phase === "done" ? "primary" : "quiet"}
          onClick={onDone.run}
        >
          {t(onDone.label)}
        </button>
      )}
      <p className="hint">{t("placement.privacy")}</p>
    </section>
  );
}
