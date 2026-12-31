import type { StoredTrack } from "@lumiglot/core";
import { useEffect, useState } from "react";
import { studyDb } from "../data/db";
import { fill } from "../history/fill";
import type { Translate } from "../i18n/i18n";
import { chapterItems } from "./store";

interface Props {
  track: StoredTrack;
  timeMs: number;
  onQuiz: () => void;
  t: Translate;
}

/** Once the last line has been said: review what was saved from this film. Nothing saved, nothing shown. */
export function AfterWatching({ track, timeMs, onQuiz, t }: Props) {
  const last = track.cues.at(-1)?.endMs;
  const ended = last !== undefined && timeMs > last;
  const { lang, title } = track;
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!ended) return;
    let live = true;
    chapterItems(studyDb(), { lang, title }).then(
      (items) => live && setCount(items.length),
      () => undefined, // an extra: the film's own screen has nothing to report
    );
    return () => {
      live = false;
    };
  }, [ended, lang, title]);
  if (!ended || count === 0) return null;
  return (
    <button type="button" className="primary after-watching" onClick={onQuiz}>
      {fill(t("quiz.after"), { n: String(count) })}
    </button>
  );
}
