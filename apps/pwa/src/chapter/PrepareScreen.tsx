import type { Profile, StoredTrack } from "@lumiglot/core";
import type { KeyWord } from "@lumiglot/nlp";
import { DictionaryCredit } from "../dictionary/DictionaryCredit";
import { fill } from "../history/fill";
import type { Translate } from "../i18n/i18n";
import { ListenWord } from "../shadow/ListenWord";
import { ChapterFrame } from "./ChapterFrame";
import { usePrepare } from "./usePrepare";

const GLOSS_LANG = "es"; // the bundled dictionary

interface Props {
  track: StoredTrack;
  profile: Profile;
  /** On to the film. */
  onDone: () => void;
  t: Translate;
}

/** Words and expressions of the film the learner probably does not know, one at a time: learn it, or known. */
export function PrepareScreen({ track, profile, onDone, t }: Props) {
  const { status, words, word, position, learnt, failed, answer } = usePrepare(track, profile);
  const count = { n: String(position + 1), total: String(words.length) };
  const otherLanguage = profile.nativeLang.split("-")[0] !== GLOSS_LANG;
  return (
    <ChapterFrame title={t("prepare.title")} film={track.title} onBack={onDone} t={t}>
      {status === "loading" && <p className="hint">{t("dictionary.loading")}</p>}
      {status === "failed" && <p role="alert">{t("prepare.failed")}</p>}
      {status === "unavailable" && <p>{t("prepare.unavailable")}</p>}
      {status === "ready" && words.length === 0 && <p>{t("prepare.none")}</p>}
      {failed && <p role="alert">{t("prepare.saveFailed")}</p>}
      {word && (
        <WordCard
          word={word}
          lang={track.lang}
          count={fill(t("prepare.progress"), count)}
          onAnswer={(learn) => void answer(learn)}
          t={t}
        />
      )}
      {words.length > 0 && !word && <Ready learnt={learnt} t={t} />}
      <button type="button" className={word ? "quiet" : "primary"} onClick={onDone}>
        {t("prepare.watch")}
      </button>
      {word && otherLanguage && <p className="hint">{t("dictionary.noNative")}</p>}
      {word && <DictionaryCredit lang={track.lang} t={t} />}
    </ChapterFrame>
  );
}

function Ready({ learnt, t }: { learnt: number; t: Translate }) {
  return (
    <div role="status">
      <p className="chapter-result">{t("prepare.done")}</p>
      <p>
        {learnt > 0 ? fill(t("prepare.doneSaved"), { n: String(learnt) }) : t("prepare.doneNone")}
      </p>
    </div>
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
        {word.kind === "expression" && <p className="hint">{t("dictionary.expression")}</p>}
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
