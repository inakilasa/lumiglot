import type { Profile, StoredTrack } from "@lumiglot/core";
import { useRef, useState } from "react";
import { studyDb } from "../data/db";
import { levelFor } from "../data/level";
import { learnKeyWord, markKnown } from "./store";
import { useKeyWords } from "./useKeyWords";

/** The words of a film, the one on screen, and what was answered to those before it. */
export function usePrepare(track: StoredTrack, profile: Profile) {
  const state = useKeyWords(track, levelFor(profile, track.lang));
  const [answers, setAnswers] = useState<readonly boolean[]>([]);
  const [failed, setFailed] = useState(false);
  const answering = useRef(false);
  const words = state.status === "ready" ? state.words : [];
  const word = words[answers.length];

  const answer = async (learn: boolean) => {
    if (!word || answering.current) return;
    answering.current = true;
    try {
      await (learn
        ? learnKeyWord(studyDb(), track, word)
        : markKnown(studyDb(), track.lang, word.key));
      setFailed(false);
      setAnswers((given) => [...given, learn]);
    } catch {
      setFailed(true);
    } finally {
      answering.current = false;
    }
  };
  const learnt = answers.filter(Boolean).length;
  return { status: state.status, words, word, position: answers.length, learnt, failed, answer };
}
