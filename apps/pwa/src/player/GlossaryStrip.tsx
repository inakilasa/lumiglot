import type { Cue } from "@lumiglot/core";
import {
  type CefrLevel,
  DICTIONARY_GLOSS_LANG,
  type GlossaryItem,
  glossaryItems,
  type LanguagePack,
  type ModeNotice,
  pushGlossary,
} from "@lumiglot/nlp";
import { activeCueIndex } from "@lumiglot/subtitles";
import { useEffect, useState } from "react";
import type { DictionaryState } from "../dictionary/useDictionary";
import type { Translate } from "../i18n/i18n";

interface Props {
  cues: readonly Cue[];
  lang: string;
  timeMs: number;
  pack: LanguagePack | null;
  dictionary: DictionaryState;
  /** What the chosen mode lacks, said here too so the black view stays honest. */
  notice?: ModeNotice;
  /** Highlight rule; absent while highlighting is off or the frequency list is loading. */
  isHard?: ((word: string) => boolean) | undefined;
  /** Expressions to learn from this level on. */
  level: CefrLevel;
  t: Translate;
}

const GLOSS_LANG = DICTIONARY_GLOSS_LANG;

/**
 * Fixed area under the subtitles with the last two highlighted words and their offline gloss.
 * Words stay after their line has gone, until newer ones replace them. Text only.
 */
export function GlossaryStrip({
  cues,
  lang,
  timeMs,
  pack,
  dictionary,
  notice = null,
  isHard,
  level,
  t,
}: Props) {
  const [items, setItems] = useState<readonly GlossaryItem[]>([]);
  const index = activeCueIndex(cues, timeMs);
  const cue = cues[index];
  const ready = dictionary.status === "ready" ? dictionary.dictionary : null;

  // A new level or highlight setting makes earlier picks wrong: start over.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset on rule change only
  useEffect(() => setItems([]), [isHard]);

  useEffect(() => {
    if (!cue || !pack || !ready || !isHard) return;
    setItems((now) => pushGlossary(now, glossaryItems(cue.text, pack, ready, isHard, level)));
  }, [cue, pack, ready, isHard, level]);

  if (notice !== null && notice !== "glossLangDiffers") {
    return (
      <section className="glossary" aria-label={t("glossary.title")}>
        <p className="glossary-empty">{t(`mode.notice.${notice}`)}</p>
      </section>
    );
  }
  if (!isHard || dictionary.status === "unavailable") return null;
  return (
    <section className="glossary" aria-label={t("glossary.title")}>
      {items.length === 0 ? (
        <p className="glossary-empty">{t("glossary.empty")}</p>
      ) : (
        <ul>
          {items.map((item) => (
            <li key={item.key}>
              <span className="hard" lang={lang}>
                {item.surface}
              </span>
              {" — "}
              <span lang={GLOSS_LANG}>{item.gloss}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
