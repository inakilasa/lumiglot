import { CEFR_LEVELS } from "@lumiglot/core";
import type { CefrLevel } from "@lumiglot/nlp";
import type { Translate } from "../i18n/i18n";

interface Props {
  level: CefrLevel;
  onChange: (level: CefrLevel) => void;
  t: Translate;
}

const isLevel = (value: string): value is CefrLevel =>
  (CEFR_LEVELS as readonly string[]).includes(value);

/** Learner level; words rarer than it are highlighted in the subtitles. */
export function LevelPicker({ level, onChange, t }: Props) {
  return (
    <div className="level-picker">
      <label>
        {t("player.level")}{" "}
        <select
          value={level}
          onChange={(event) => {
            if (isLevel(event.target.value)) onChange(event.target.value);
          }}
        >
          {CEFR_LEVELS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>
      <p className="hint">
        <span className="hard">{t("player.highlightSample")}</span> {t("player.highlightHint")}
      </p>
    </div>
  );
}
