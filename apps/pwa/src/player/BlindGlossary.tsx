import type { Cue } from "@lumiglot/core";
import type { CefrLevel, LanguagePack, ModeNotice } from "@lumiglot/nlp";
import type { DictionaryState } from "../dictionary/useDictionary";
import type { Translate } from "../i18n/i18n";
import { GlossaryStrip } from "./GlossaryStrip";

interface Props {
  /** The line asked for; absent = covered. */
  cue: Cue | undefined;
  lang: string;
  dictionary: DictionaryState;
  pack: LanguagePack | null;
  notice: ModeNotice;
  isHard: ((word: string) => boolean) | undefined;
  level: CefrLevel;
  t: Translate;
}

/**
 * The word strip while listening blind: empty (same height, invisible to a screen reader) until
 * a line is asked for, then only that line's words. It is rebuilt per line, so words from lines
 * that were never shown can not stay in it.
 */
export function BlindGlossary({ cue, lang, dictionary, pack, notice, isHard, level, t }: Props) {
  if (!cue) return <div className="glossary glossary-covered" aria-hidden="true" />;
  return (
    <GlossaryStrip
      key={cue.id}
      cues={[cue]}
      lang={lang}
      timeMs={cue.startMs}
      pack={pack}
      dictionary={dictionary}
      notice={notice}
      isHard={isHard}
      level={level}
      t={t}
    />
  );
}
