import type { DifficultyLabel, TrackDifficulty } from "@lumiglot/nlp";
import type { MessageKey, Translate } from "../i18n/i18n";

const LABEL_KEYS: Record<DifficultyLabel, MessageKey> = {
  easy: "difficulty.easy",
  medium: "difficulty.medium",
  hard: "difficulty.hard",
  veryHard: "difficulty.veryHard",
};

export function DifficultyBadge({ difficulty, t }: { difficulty: TrackDifficulty; t: Translate }) {
  const unknown = Math.round(difficulty.unknownRatio * 100);
  const speed = Math.round(difficulty.wordsPerMinute);
  return (
    <p className="difficulty">
      <strong>{t("difficulty.title")}: </strong>
      {t(LABEL_KEYS[difficulty.label])}{" "}
      <span className="hint">
        ({unknown}% {t("difficulty.unknown")} · {speed} {t("difficulty.wpm")})
      </span>
    </p>
  );
}
