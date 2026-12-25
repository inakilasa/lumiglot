import type { Profile, StoredTrack } from "@lumiglot/core";
import type { TvTrackKind } from "@lumiglot/subtitles";
import { useId } from "react";
import type { Translate } from "../i18n/i18n";
import { TvPreview } from "./TvPreview";
import { useTvExport } from "./useTvExport";

const KINDS: readonly TvTrackKind[] = ["dual", "originalPlusWords", "wordsOnly"];

interface Props {
  track: StoredTrack;
  profile: Profile;
  t: Translate;
}

export function TvExportForm({ track, profile, t }: Props) {
  const id = useId();
  const tv = useTvExport(track, profile);
  const message = tv.block !== null ? t(`tv.${tv.block}`) : "";
  const outcome = tv.outcome !== null ? t(`tv.outcome.${tv.outcome}`) : "";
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
              checked={tv.kind === option}
              onChange={() => tv.setKind(option)}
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
        min="-3600"
        max="3600"
        value={tv.shift}
        aria-describedby={`${id}-shift-hint`}
        onChange={(event) => tv.setShift(event.target.value)}
      />
      <p className="hint" id={`${id}-shift-hint`}>
        {t("tv.shift.hint")}
      </p>
      <p role="status" className={message === "" ? "visually-hidden" : "feedback"}>
        {message}
      </p>
      <button type="button" disabled={tv.block !== null} onClick={tv.prepare}>
        {t("tv.prepare")}
      </button>
      {tv.file && <TvPreview file={tv.file} onSave={tv.save} t={t} />}
      <p role="status" className={outcome === "" ? "visually-hidden" : "feedback"}>
        {outcome}
      </p>
    </div>
  );
}
