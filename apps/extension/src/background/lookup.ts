// Answers from the content script: dictionary entries for a clicked word, glosses of the hard
// words in a line, saving a word. Everything it gets is untrusted and was validated by the caller.
import { glossaryItems, isAboveLevelByLemma, lookupSelection, studyLangOf } from "@lumiglot/nlp";
import {
  type DataMessage,
  type GlossesReply,
  type LookupReply,
  MAX_GLOSSES,
  MAX_SAVED_TEXT,
} from "../shared/messages";
import { saveWord } from "../shared/saved";
import { levelIn, readSettings } from "../shared/settings";
import { loadLanguage } from "./data";

export async function lookup(message: Extract<DataMessage, { type: "lookup" }>) {
  const reply = async (): Promise<LookupReply> => {
    const lang = studyLangOf(message.lang);
    if (lang === undefined) return { status: "unavailable", results: [] };
    try {
      const { pack, dictionary } = await loadLanguage(lang);
      const found = lookupSelection(dictionary, pack, message.line, message.from, message.to);
      return {
        status: "ready",
        results: found.map((entry) => ({
          term: entry.term,
          kind: entry.kind,
          // Too long to save: then it is not offered.
          text: entry.text && entry.text.length <= MAX_SAVED_TEXT ? entry.text : undefined,
          senses: entry.senses.map(([pos, glosses, defs]) => [pos, [...glosses], [...defs]]),
        })),
      };
    } catch {
      return { status: "failed", results: [] };
    }
  };
  return reply();
}

export async function glosses(
  message: Extract<DataMessage, { type: "glosses" }>,
): Promise<GlossesReply> {
  const lang = studyLangOf(message.lang);
  if (lang === undefined) return { status: "unavailable", items: [] };
  try {
    const settings = await readSettings();
    // Nobody needs the hard words of their own language (a Spanish speaker, a Spanish film).
    if (lang === studyLangOf(settings.nativeLang)) return { status: "unavailable", items: [] };
    const { pack, dictionary } = await loadLanguage(lang);
    const level = levelIn(settings, lang);
    const isHard = (word: string) => isAboveLevelByLemma(word, pack, level);
    const found = glossaryItems(message.line, pack, dictionary, isHard, level);
    const items = found.slice(0, MAX_GLOSSES).map(({ key, surface, gloss, kind }) => ({
      surface: surface.length <= MAX_SAVED_TEXT ? surface : key.slice(0, MAX_SAVED_TEXT),
      gloss,
      kind,
    }));
    return { status: "ready", items };
  } catch {
    return { status: "failed", items: [] };
  }
}

export async function save(message: Extract<DataMessage, { type: "save-word" }>) {
  try {
    await saveWord({
      lang: message.lang,
      kind: message.kind,
      text: message.text,
      sentence: message.sentence,
      title: message.title,
      timestampMs: message.timestampMs,
    });
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
