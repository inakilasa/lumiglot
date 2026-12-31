import type { StoredTrack } from "@lumiglot/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { studyDb } from "../data/db";
import { recordStats } from "../stats/record";
import { buildQuiz, fillerWords, type QuizQuestion } from "./quiz";
import { answerQuiz, chapterItems } from "./store";

/** The questions of a film, the answer to the one on screen, and how many were right. */
export function useQuiz(opened: StoredTrack) {
  // The film as it was opened: a native line that lands late does not start the quiz again.
  const [track] = useState(opened);
  const [saved, setSaved] = useState(0);
  const [questions, setQuestions] = useState<readonly QuizQuestion[] | null>(null);
  const [position, setPosition] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [right, setRight] = useState(0);
  const [failed, setFailed] = useState(false);
  const answered = useRef(-1);

  const start = useCallback(() => {
    answered.current = -1;
    setPosition(0);
    setPicked(null);
    setRight(0);
    chapterItems(studyDb(), track).then(
      (items) => {
        setSaved(items.length);
        setQuestions(buildQuiz(items, fillerWords(track.cues, track.lang)));
      },
      () => setFailed(true),
    );
  }, [track]);
  useEffect(start, [start]);

  const question = questions?.[position];
  const answer = (option: string) => {
    if (!question || answered.current === position) return; // a second tap on the same question
    answered.current = position;
    const isRight = option === question.item.text;
    setPicked(option);
    if (isRight) setRight((n) => n + 1);
    answerQuiz(studyDb(), question.item, isRight).then(
      (counted) => counted && recordStats(question.item.lang, { reviews: 1 }),
      () => setFailed(true),
    );
  };
  const next = () => {
    setPicked(null);
    setPosition((n) => n + 1);
  };
  return { questions, saved, question, position, picked, right, failed, answer, next, start };
}
