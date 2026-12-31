import type { Profile, StoredTrack } from "@lumiglot/core";
import type { KeyWord } from "@lumiglot/nlp";
import { useRef, useState } from "react";
import { studyDb } from "../data/db";
import { DictionaryCredit } from "../dictionary/DictionaryCredit";
import { fill } from "../history/fill";
import type { Translate } from "../i18n/i18n";
import { ListenWord } from "../shadow/ListenWord";
import { ChapterFrame } from "./ChapterFrame";
import { learnKeyWord, markKnown } from "./store";
import { useKeyWords } from "./useKeyWords";

const GLOSS_LANG = "es"; // the bundled dictionary

interface Props {
  track: StoredTrack;
  profile: Profile;
  /** On to the film. */
  onDone: () => void;
  t: Translate;
}

/** Up to ten words of the film the learner probably does not know, one at a time: learn it, or known. */
export function PrepareScreen({ track, profile, onDone, t }: Props) {
  const state = useKeyWords(track, profile.cefr);
  const [answers, setAnswers] = useState<readonly boolean[]>([]);
  const [failed, setFailed] = useState(false);
  const answering = useRef(false);
  const words = state.status === "ready" ? state.words : [];
  const word = words[answers.length];
  const learnt = answers.filter(Boolean).length;

  const answer = async (current: KeyWord, learn: boolean) => {
    if (answering.current) return;
    answering.current = true;
    try {
      await (learn
        ? learnKeyWord(studyDb(), track, current)
        : markKnown(studyDb(), track.lang, current.key));
      setFailed(false);
      setAnswers((given) => [...given, learn]);
    } catch {
      setFailed(true);
    } finally {
      answering.current = false;
    }
  };

  return (
    <ChapterFrame title={t("prepare.title")} film={track.title} onBack={onDone} t={t}>
      {state.status === "loading" && <p className="hint">{t("dictionary.loading")}</p>}
      {state.status === "failed" && <p role="alert">{t("prepare.failed")}</p>}
      {state.status === "unavailable" && <p>{t("prepare.unavailable")}</p>}
      {state.status === "ready" && words.length === 0 && <p>{t("prepare.none")}</p>}
      {failed && <p role="alert">{t("prepare.saveFailed")}</p>}
      {word && (
        <WordCard
          word={word}
          lang={track.lang}
          count={fill(t("prepare.progress"), {
            n: String(answers.length + 1),
            total: String(words.length),
          })}
          onAnswer={(learn) => void answer(word, learn)}
          t={t}
        />
      )}
      {words.length > 0 && !word && (
        <div role="status">
          <p className="chapter-result">{t("prepare.done")}</p>
          <p>
            {learnt > 0
              ? fill(t("prepare.doneSaved"), { n: String(learnt) })
              : t("prepare.doneNone")}
          </p>
        </div>
      )}
      <button type="button" className={word ? "quiet" : "primary"} onClick={onDone}>
        {t("prepare.watch")}
      </button>
      {word && profile.nativeLang.split("-")[0] !== GLOSS_LANG && (
        <p className="hint">{t("dictionary.noNative")}</p>
      )}
      {word && <DictionaryCredit t={t} />}
    </ChapterFrame>
  );
}

interface CardProps {
  word: KeyWord;
  lang: string;
  count: string;
  onAnswer: (learn: boolean) => void;
  t: Translate;
}

/** The word and its meaning. Not its line: that would tell the film. */
function WordCard({ word, lang, count, onAnswer, t }: CardProps) {
  const isForm = word.key.toLowerCase() !== word.surface.toLowerCase();
  return (
    <div className="flash on-field">
      <p className="status">{count}</p>
      <div className="chapter-word" aria-live="polite">
        <p className="word-title" lang={lang}>
          {word.surface}
        </p>
        {isForm && (
          <p className="hint" lang={lang}>
            {word.key}
          </p>
        )}
        <p className="chapter-gloss" lang={GLOSS_LANG}>
          {word.gloss}
        </p>
        {word.lines > 1 && (
          <p className="hint">{fill(t("prepare.times"), { n: String(word.lines) })}</p>
        )}
      </div>
      <ListenWord text={word.surface} lang={lang} t={t} />
      <div className="review-answers">
        <button type="button" onClick={() => onAnswer(false)}>
          {t("prepare.known")}
        </button>
        <button type="button" onClick={() => onAnswer(true)}>
          {t("prepare.learn")}
        </button>
      </div>
    </div>
  );
}
