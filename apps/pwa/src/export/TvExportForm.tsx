import type { Profile, StoredTrack } from "@lumiglot/core";
import { formatClock } from "@lumiglot/core";
import { DICTIONARY_GLOSS_LANG } from "@lumiglot/nlp";
import type { TvTrackKind } from "@lumiglot/subtitles";
import { useId, useState } from "react";
import { useDictionary } from "../dictionary/useDictionary";
import type { MessageKey, Translate } from "../i18n/i18n";
import { displayWithDefaults } from "../player/DisplayPrefs";
import { useHardWords } from "../player/useHardWords";
import { makeTvFile, type TvFile, type WordTools } from "./make-file";
import { exportRefusal } from "./policy";
import { type SaveOutcome, saveTextFile } from "./save-file";

const KINDS: readonly TvTrackKind[] = ["dual", "originalPlusWords", "wordsOnly"];

interface Props {
  track: StoredTrack;
  profile: Profile;
  t: Translate;
}

/** The kind the learner already uses in the player. */
export function defaultKind(mode: string | undefined, hasNative: boolean): TvTrackKind {
  if (mode === "hardWords") return "originalPlusWords";
  if (mode === "native") return hasNative ? "dual" : "originalPlusWords";
  return hasNative ? "dual" : "originalPlusWords";
}

export function TvExportForm({ track, profile, t }: Props) {
  const id = useId();
  const mode = displayWithDefaults(profile.display).subtitleMode;
  const [kind, setKind] = useState<TvTrackKind>(defaultKind(mode, track.native !== undefined));
  const [shift, setShift] = useState("0");
  const [file, setFile] = useState<TvFile | null>(null);
  const [outcome, setOutcome] = useState<SaveOutcome | "error" | null>(null);
  const { pack, isHard, frequency } = useHardWords(track.lang, profile.cefr);
  const dictionary = useDictionary(track.lang);

  const wordKind = kind !== "dual";
  const glossOk = profile.nativeLang.split("-")[0]?.toLowerCase() === DICTIONARY_GLOSS_LANG;
  const words: WordTools | null =
    pack && frequency && dictionary.status === "ready"
      ? { pack, dictionary: dictionary.dictionary, isHard }
      : null;
  const refusal = exportRefusal(track, kind);
  const missing: MessageKey | null =
    refusal !== null
      ? `tv.refused.${refusal}`
      : kind === "dual" && !track.native
        ? "tv.needNative"
        : wordKind && !glossOk
          ? "tv.needSpanish"
          : wordKind && !words
            ? "tv.needWords"
            : null;

  const change = (action: () => void) => {
    action();
    setFile(null);
    setOutcome(null);
  };
  const prepare = () => {
    setOutcome(null);
    setFile(makeTvFile(track, kind, wordKind ? words : null, Number(shift.replace(",", "."))));
  };
  const save = async () => {
    if (!file) return;
    try {
      setOutcome(await saveTextFile(file.name, file.text));
    } catch {
      setOutcome("error");
    }
  };

  return (
    <div className="tv-export-body">
      <p className="hint">{t("tv.intro")}</p>
      <fieldset>
        <legend>{t("tv.kind")}</legend>
        {KINDS.map((option) => (
          <label key={option} className="check">
            <input
              type="radio"
              name={`${id}-kind`}
              checked={kind === option}
              onChange={() => change(() => setKind(option))}
            />
            <span>{t(`tv.kind.${option}`)}</span>
          </label>
        ))}
      </fieldset>
      <label htmlFor={`${id}-shift`}>{t("tv.shift")}</label>
      <input
        id={`${id}-shift`}
        type="number"
        inputMode="decimal"
        step="0.5"
        value={shift}
        aria-describedby={`${id}-shift-hint`}
        onChange={(event) => change(() => setShift(event.target.value))}
      />
      <p className="hint" id={`${id}-shift-hint`}>
        {t("tv.shift.hint")}
      </p>
      {missing !== null && (
        <p role="status" className="feedback">
          {t(missing)}
        </p>
      )}
      <button type="button" disabled={missing !== null} onClick={prepare}>
        {t("tv.prepare")}
      </button>
      {file && (
        <section aria-label={t("tv.preview")} className="tv-preview">
          <p role="status">
            {file.count === 0 ? t("tv.empty") : `${file.count} ${t("tv.cues")} · ${file.name}`}
          </p>
          <ol>
            {file.preview.map((cue) => (
              <li key={cue.startMs}>
                <time>{formatClock(cue.startMs)}</time>
                <span className="tv-cue-text">{cue.text}</span>
              </li>
            ))}
          </ol>
          <button type="button" className="primary" disabled={file.count === 0} onClick={save}>
            {t("tv.save")}
          </button>
          {outcome !== null && (
            <p role="status" className="feedback">
              {t(`tv.outcome.${outcome}`)}
            </p>
          )}
          <p className="hint">{t("tv.howto")}</p>
        </section>
      )}
    </div>
  );
}
