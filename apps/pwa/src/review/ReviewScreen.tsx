import { formatClock } from "@lumiglot/core";
import type { Grade } from "@lumiglot/srs";
import { useEffect, useRef, useState } from "react";
import { filmColour } from "../app/film-colour";
import { studyDb } from "../data/db";
import type { Translate } from "../i18n/i18n";
import { recordStats } from "../stats/record";
import { answerCard, clozeSentence, type DueCard, listDue } from "./store";

const GRADES: readonly { grade: Grade; key: "again" | "hard" | "good" | "easy" }[] = [
  { grade: 1, key: "again" },
  { grade: 2, key: "hard" },
  { grade: 3, key: "good" },
  { grade: 4, key: "easy" },
];

/** Spaced review of saved words: the line with the word hidden, then the answer, then a grade. */
export function ReviewScreen({ t }: { t: Translate }) {
  const [queue, setQueue] = useState<DueCard[] | null>(null);
  const [position, setPosition] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [failed, setFailed] = useState(false);
  const answering = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
    listDue(studyDb()).then(setQueue, () => setFailed(true));
  }, []);

  const current = queue?.[position];
  const answer = async (grade: Grade) => {
    if (current === undefined || answering.current) return;
    answering.current = true;
    try {
      await answerCard(studyDb(), current, grade);
      recordStats(current.item.lang, { reviews: 1 });
      setFailed(false);
      setRevealed(false);
      setPosition((p) => p + 1);
    } catch {
      setFailed(true);
    } finally {
      answering.current = false;
    }
  };

  return (
    <section className="screen review" aria-labelledby="review-title">
      <h2 id="review-title" ref={headingRef} tabIndex={-1}>
        {t("review.title")}
      </h2>
      {failed && <p role="alert">{t("review.storageError")}</p>}
      {queue?.length === 0 && <p className="hint">{t("review.empty")}</p>}
      {queue !== null && queue.length > 0 && current === undefined && (
        <p role="status">{t("review.done")}</p>
      )}
      {queue !== null && current !== undefined && (
        <div className="flash on-field" data-film={filmColour(current.item.titleRef?.title)}>
          <p className="status" aria-live="polite">
            {t("review.progress")} {position + 1} / {queue.length}
          </p>
          <p className="saved-sentence" lang={current.item.lang}>
            {revealed ? current.item.sentence : clozeSentence(current.item)}
          </p>
          {revealed ? (
            <>
              <p className="placement-word" lang={current.item.lang}>
                {current.item.text}
              </p>
              <p className="hint">
                {[
                  current.item.titleRef?.title,
                  current.item.timestampMs === undefined
                    ? undefined
                    : formatClock(current.item.timestampMs),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <div className="review-answers">
                {GRADES.map(({ grade, key }) => (
                  <button key={key} type="button" onClick={() => void answer(grade)}>
                    {t(`review.${key}`)}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <button type="button" className="primary" onClick={() => setRevealed(true)}>
              {t("review.show")}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
