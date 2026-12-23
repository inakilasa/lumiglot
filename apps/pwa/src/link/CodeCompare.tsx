import { useEffect, useRef } from "react";
import type { Translate } from "../i18n/i18n";

interface Props {
  /** Id of the heading that names the surrounding panel. */
  titleId: string;
  digits: string;
  confirmedHere: boolean;
  confirmedThere: boolean;
  /** This device is linked to others and will leave them (enterer only). */
  replaces: boolean;
  t: Translate;
  onYes: () => void;
  onNo: () => void;
}

/**
 * The six digits both users compare. Plain buttons, no form: Enter never answers "yes", and
 * focus starts on the question, not on a button.
 */
export function CodeCompare({
  titleId,
  digits,
  confirmedHere,
  confirmedThere,
  replaces,
  t,
  onYes,
  onNo,
}: Props) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  const spoken = digits.split("").join(" ");
  return (
    <div className="code-compare">
      <h3 id={titleId} ref={title} tabIndex={-1}>
        {t("link.code.compareTitle")}
      </h3>
      <p className="code-digits" role="img" aria-label={`${t("link.code.digitsLabel")}: ${spoken}`}>
        <span aria-hidden="true">
          {digits.slice(0, 3)} {digits.slice(3)}
        </span>
      </p>
      <p className="hint">{t("link.code.compareHelp")}</p>
      {replaces && <p className="feedback error">{t("link.confirm.replaces")}</p>}
      {confirmedHere ? (
        <p role="status" className="feedback ok">
          {t("link.code.waitingOther")}
        </p>
      ) : (
        <div className="actions code-answers">
          <button type="button" className="primary" onClick={onYes}>
            {t("link.code.yes")}
          </button>
          <button type="button" onClick={onNo}>
            {t("link.code.no")}
          </button>
        </div>
      )}
      <p role="status" className={confirmedThere ? "hint" : "visually-hidden"}>
        {confirmedThere ? t("link.code.otherSaidYes") : ""}
      </p>
    </div>
  );
}
