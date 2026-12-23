import { useState } from "react";
import type { Candidate } from "../asr/model-choice";
import type { useAsrModel } from "../asr/useAsrModel";
import type { Translate } from "../i18n/i18n";
import { FitLines, megabytes, modelName } from "./asr-words";

interface Props {
  model: ReturnType<typeof useAsrModel>;
  busy: boolean;
  t: Translate;
}

/**
 * The user's own choice (ADR-0008): another model, or none. A model the app would not pick by
 * itself asks once more with an honest warning. Choosing never downloads: the offer card does.
 */
export function AsrManualChoice({ model, busy, t }: Props) {
  const [asking, setAsking] = useState<Candidate | null>(null);
  const { choice } = model;
  if (!choice) return null;
  const others = choice.candidates.filter((c) => c.id !== choice.pick);
  const manual = choice.reason === "manual" || choice.reason === "manual-none";
  const pick = (c: Candidate) => (c.skip ? setAsking(c) : void model.choose(c.id));
  if (asking) {
    return (
      <fieldset className="listen-notice">
        <legend>{modelName(t, asking.id)}</legend>
        <p>
          {t("asr.manual.warning")} {asking.skip && t(`asr.skip.${asking.skip}`)}{" "}
          {t("asr.manual.risk")}
        </p>
        <div className="actions">
          <button type="button" onClick={() => setAsking(null)}>
            {t("asr.manual.cancel")}
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => {
              setAsking(null);
              // A crashed model is "try again": its crash is forgotten, then it is the user's choice.
              void (asking.skip === "crashed" ? model.retry(asking.id) : model.choose(asking.id));
            }}
          >
            {t("asr.manual.confirm")}
          </button>
        </div>
      </fieldset>
    );
  }
  return (
    // Remounted (closed) after each choice: the offer card above shows what it changed.
    <details className="asr-manual" key={`${choice.reason}-${choice.pick ?? "none"}`}>
      <summary>{t("asr.manual.title")}</summary>
      {others.map((c) => (
        <div key={c.id} className="asr-manual-item">
          <button type="button" disabled={busy} onClick={() => pick(c)}>
            {t("asr.manual.use")} {modelName(t, c.id)}
            {c.installed ? "" : ` (${megabytes(c.missingBytes)})`}
          </button>
          <FitLines candidate={c} t={t} />
        </div>
      ))}
      {choice.reason !== "manual-none" && (
        <button type="button" disabled={busy} onClick={() => void model.choose("none")}>
          {t("asr.manual.none")}
        </button>
      )}
      {manual && (
        <button type="button" disabled={busy} onClick={() => void model.choose(undefined)}>
          {t("asr.manual.auto")}
        </button>
      )}
    </details>
  );
}
