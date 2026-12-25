import { fill } from "../history/fill";
import type { Translate } from "../i18n/i18n";
import type { ComparedTake } from "./useLineCompare";

interface Props {
  take: ComparedTake;
  lang: string;
  t: Translate;
}

/**
 * "Words understood": the line with each word marked (not by colour alone), the count and what
 * the model wrote. Text only: the line and the transcript are untrusted.
 */
export function ShadowResult({ take, lang, t }: Props) {
  const { comparison, heard } = take;
  return (
    <div className="shadow-result">
      {comparison.total > 0 && (
        <p className="shadow-count">
          {fill(t("shadow.result.count"), {
            heard: String(comparison.heard),
            total: String(comparison.total),
          })}
        </p>
      )}
      <p className="shadow-words" lang={lang}>
        {comparison.parts.map((part, index) =>
          part.status === undefined ? (
            // biome-ignore lint/suspicious/noArrayIndexKey: parts never reorder
            <span key={index}>{part.text}</span>
          ) : (
            // biome-ignore lint/suspicious/noArrayIndexKey: parts never reorder
            <span key={index} className={`shadow-word ${part.status}`}>
              {part.text}
              {part.status !== "heard" && (
                <span className="visually-hidden"> ({t(`shadow.word.${part.status}`)})</span>
              )}
            </span>
          ),
        )}
      </p>
      <p className="hint">
        {t("shadow.result.heard")}{" "}
        {heard === "" ? t("shadow.result.nothing") : <q lang={lang}>{heard}</q>}
      </p>
      <p className="hint">{t("shadow.result.caution")}</p>
    </div>
  );
}
