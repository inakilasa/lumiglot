// What the plugin works out for one film: its lines with the translation and the hard words, the
// words worth learning first, and the subtitle files any TV can show. Pure.
import type { Cue, NativeTrack } from "@lumiglot/core";
import {
  type CefrLevel,
  type Dictionary,
  type DifficultyLabel,
  type GlossaryItem,
  glossaryItems,
  isAboveLevelByLemma,
  keyWords,
  type LanguagePack,
  lookupSelection,
  shortGloss,
  trackDifficulty,
} from "@lumiglot/nlp";
import {
  buildTvCues,
  pairNativeTrack,
  parseSubtitles,
  serializeTvSrt,
  type TvGroup,
} from "@lumiglot/subtitles";
import { wordCards } from "../shared/word-cards";
import { serializeAss } from "./ass";
import { addCards, inCapitals, withCapitals } from "./capitals";

export interface WordTools {
  pack: LanguagePack;
  dictionary: Dictionary;
}

export interface PreparedWord {
  key: string;
  surface: string;
  gloss: string;
}

export interface PreparedLine {
  startMs: number;
  endMs: number;
  text: string;
  native: string;
  words: PreparedWord[];
}

export interface Prepared {
  lines: PreparedLine[];
  keyWords: (PreparedWord & { sentence: string; startMs: number })[];
  difficulty: DifficultyLabel | null;
  /** Subtitle files for the TV; null when that kind cannot be made for this film. */
  originalSrt: string;
  dualSrt: string | null;
  wordsSrt: string | null;
  /** The same two with colour, and the words beside the picture. */
  dualAss: string | null;
  wordsAss: string | null;
}

export interface PrepareInput {
  study: string;
  native: string | null;
  studyLang: string;
  nativeLang: string;
  level: CefrLevel;
}

const toWord = ({ key, surface, gloss }: GlossaryItem): PreparedWord => ({ key, surface, gloss });

function dualGroups(cues: readonly Cue[], native: NativeTrack): TvGroup[] {
  const byId = new Map(cues.map((cue) => [cue.id, cue]));
  return native.lines.flatMap((line) => {
    const group = line.primaryIds.flatMap((id) => byId.get(id) ?? []);
    return group.length > 0 ? [{ cues: group, native: line.native }] : [];
  });
}

const single = (cues: readonly Cue[]): TvGroup[] =>
  cues.map((cue) => ({ cues: [cue], native: [] }));

/** Cue id → translation. Every cue of a group shows the whole group's translation. */
function nativeByCue(native: NativeTrack | null): Map<string, string> {
  const map = new Map<string, string>();
  for (const line of native?.lines ?? []) {
    for (const id of line.primaryIds) map.set(id, line.native.join("\n"));
  }
  return map;
}

type TvTracks = Pick<Prepared, "originalSrt" | "dualSrt" | "wordsSrt" | "dualAss" | "wordsAss">;

function tvTracks(
  cues: readonly Cue[],
  lines: readonly PreparedLine[],
  native: NativeTrack | null,
  hasWords: boolean,
): TvTracks {
  const withText = (texts: readonly string[]) =>
    cues.map((cue, i) => ({ ...cue, text: texts[i] ?? cue.text }));
  const alone = (texts: readonly string[]) =>
    buildTvCues({ kind: "originalPlusWords", groups: single(withText(texts)) });
  const cards = wordCards(lines);
  // With the translation below, every hard word can be marked; alone, only those explained.
  const marked = withText(lines.map((line) => inCapitals(line.text, line.words)));
  return {
    originalSrt: serializeTvSrt(alone([])),
    dualSrt: native
      ? serializeTvSrt(buildTvCues({ kind: "dual", groups: dualGroups(marked, native) }))
      : null,
    wordsSrt: hasWords ? serializeTvSrt(addCards(alone(withCapitals(lines, cards)), cards)) : null,
    dualAss: native ? serializeAss(lines, true) : null,
    wordsAss: hasWords ? serializeAss(lines, false) : null,
  };
}

export function prepare(input: PrepareInput, tools: WordTools | null): Prepared {
  const { cues } = parseSubtitles(input.study);
  const native = input.native
    ? pairNativeTrack(
        cues,
        parseSubtitles(input.native).cues,
        { lang: input.nativeLang, source: { provider: "jellyfin", ref: "native" } },
        0,
      )
    : null;
  const translations = nativeByCue(native);
  const isHard = (word: string) =>
    tools !== null && isAboveLevelByLemma(word, tools.pack, input.level);
  const glosses = (line: string) =>
    tools ? glossaryItems(line, tools.pack, tools.dictionary, isHard).map(toWord) : [];
  const learner = { level: input.level, lexemes: new Map(), saved: new Set<string>() };
  const lines = cues.map((cue) => ({
    startMs: cue.startMs,
    endMs: cue.endMs,
    text: cue.text,
    native: translations.get(cue.id) ?? "",
    words: glosses(cue.text),
  }));
  return {
    lines,
    keyWords: tools
      ? keyWords(cues, tools.pack, tools.dictionary, learner).map((word) => ({
          ...toWord(word),
          sentence: word.cue.text,
          startMs: word.cue.startMs,
        }))
      : [],
    difficulty: tools ? (trackDifficulty(cues, tools.pack, isHard)?.label ?? null) : null,
    ...tvTracks(cues, lines, native, tools !== null),
  };
}

/** Meanings of the word at `index` of a line: the expression it is part of first, then the word. */
export function lookupWord(line: string, index: number, tools: WordTools): PreparedWord[] {
  return lookupSelection(tools.dictionary, tools.pack, line, index, index)
    .sort((a, b) => Number(b.kind === "expression") - Number(a.kind === "expression"))
    .map(({ term, senses }) => ({ key: term, surface: term, gloss: shortGloss(senses, [term]) }))
    .filter((word) => word.gloss !== "");
}
