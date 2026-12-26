import { ACTIVE_MIN_REVIEWS, ACTIVE_MIN_SECONDS } from "@lumiglot/core";
import { useState } from "react";
import { fill } from "../history/fill";
import type { Translate } from "../i18n/i18n";
import { languageName } from "./format";
import { MinutesChart } from "./MinutesChart";
import { ProgressTable } from "./ProgressTable";
import { useProgress } from "./useProgress";

/** "Your progress" on Home: only this device, no comparison, no estimate of level. */
export function ProgressSection({
  t,
  locale,
  lang,
}: {
  t: Translate;
  locale: string;
  lang: string;
}) {
  const { summary, failed, erase } = useProgress(lang);
  const [asking, setAsking] = useState(false);
  const [erased, setErased] = useState(false);
  if (summary === null && !failed) return null;
  return (
    <section className="progress-section" aria-labelledby="progress-title">
      <h2 id="progress-title">{t("progress.title")}</h2>
      {failed && <p role="alert">{t("progress.error")}</p>}
      {summary && !summary.hasData && <p className="hint">{t("progress.empty")}</p>}
      {summary?.hasData && (
        <>
          <p className="hint">
            {fill(t("progress.lang"), { lang: languageName(summary.lang, locale) })}
          </p>
          <p className="progress-streak">
            {fill(t("progress.streak"), { n: String(summary.streak) })}
            <span className="hint">
              {" "}
              {fill(t("progress.streakHelp"), {
                minutes: String(ACTIVE_MIN_SECONDS / 60),
                reviews: String(ACTIVE_MIN_REVIEWS),
              })}
            </span>
          </p>
          <ProgressTable week={summary.week} total={summary.total} t={t} />
          <MinutesChart days={summary.chart} locale={locale} t={t} />
          <p className="hint">{t("progress.local")}</p>
          {asking ? (
            <div role="alertdialog" aria-label={t("progress.erase")} className="history-confirm">
              <p>{t("progress.eraseAsk")}</p>
              <button
                type="button"
                onClick={() => {
                  void erase().then(
                    () => {
                      setAsking(false);
                      setErased(true);
                    },
                    () => setAsking(false),
                  );
                }}
              >
                {t("progress.eraseYes")}
              </button>
              <button type="button" onClick={() => setAsking(false)}>
                {t("history.clearNo")}
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setAsking(true)}>
              {t("progress.erase")}
            </button>
          )}
        </>
      )}
      {erased && <p role="status">{t("progress.erased")}</p>}
    </section>
  );
}
