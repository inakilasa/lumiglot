import type { StoredTrack } from "@lumiglot/core";
import { useEffect, useRef } from "react";
import { fill } from "../history/fill";
import type { Translate } from "../i18n/i18n";
import { ListenWord } from "../shadow/ListenWord";
import { ChapterFrame } from "./ChapterFrame";
import type { QuizQuestion } from "./quiz";
import { useQuiz } from "./useQuiz";

interface Props {
  track: StoredTrack;
  onDone: () => void;
  t: Translate;
}

/** After the film: its lines with a saved word missing, and the word to choose. */
export function QuizScreen({ track, onDone, t }: Props) {
  const quiz = useQuiz(track);
  const { questions, question, position, right } = quiz;
  const total = questions?.length ?? 0;
  const finished = total > 0 && !question;
  return (
    <ChapterFrame title={t("quiz.title")} film={track.title} onBack={onDone} t={t}>
      {quiz.failed && <p role="alert">{t("quiz.failed")}</p>}
      {questions?.length === 0 && <p>{t(quiz.saved > 0 ? "quiz.tooFew" : "quiz.empty")}</p>}
      {question && (
        <QuestionCard
          key={position}
          question={question}
          count={fill(t("quiz.progress"), { n: String(position + 1), total: String(total) })}
          picked={quiz.picked}
          last={position + 1 === total}
          onPick={quiz.answer}
          onNext={quiz.next}
          t={t}
        />
      )}
      {finished && (
        <>
          <div role="status">
            <p className="chapter-result">
              {fill(t("quiz.result"), { right: String(right), total: String(total) })}
            </p>
            <p>{t("quiz.resultHelp")}</p>
          </div>
          <button type="button" className="primary" onClick={onDone}>
            {t("chapter.back")}
          </button>
          <button type="button" className="quiet" onClick={quiz.start}>
            {t("quiz.again")}
          </button>
        </>
      )}
    </ChapterFrame>
  );
}

interface CardProps {
  question: QuizQuestion;
  count: string;
  picked: string | null;
  last: boolean;
  onPick: (option: string) => void;
  onNext: () => void;
  t: Translate;
}

function QuestionCard({ question, count, picked, last, onPick, onNext, t }: CardProps) {
  const { item, line, options } = question;
  const next = useRef<HTMLButtonElement>(null);
  // The option pressed is gone: keyboard and screen-reader users go on from «Next».
  useEffect(() => {
    if (picked !== null) next.current?.focus();
  }, [picked]);
  const verdict =
    picked === item.text ? t("quiz.right") : fill(t("quiz.wrong"), { word: item.text });
  return (
    <div className="flash on-field">
      <p className="status">
        {count} · {t("quiz.question")}
      </p>
      <p className="saved-sentence" lang={item.lang}>
        {picked === null ? line : item.sentence}
      </p>
      <p role="status" className={picked === null ? "visually-hidden" : "chapter-gloss"}>
        {picked === null ? "" : verdict}
      </p>
      {picked === null ? (
        <div className="review-answers">
          {options.map((option) => (
            <button key={option} type="button" lang={item.lang} onClick={() => onPick(option)}>
              {option}
            </button>
          ))}
        </div>
      ) : (
        <>
          <ListenWord text={item.sentence} lang={item.lang} t={t} />
          <button type="button" className="primary" ref={next} onClick={onNext}>
            {t(last ? "quiz.finish" : "quiz.next")}
          </button>
        </>
      )}
    </div>
  );
}
