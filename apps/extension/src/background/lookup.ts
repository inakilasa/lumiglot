// Answers from the content script: dictionary entries for a clicked word, glosses of the hard
// words in a line, saving a word. Everything it gets is untrusted and was validated by the caller.
import { glossaryItems, isAboveLevelByLemma, lookupSelection, studyLangOf } from "@lumiglot/nlp";
import type { DataMessage, GlossesReply, LookupReply } from "../shared/messages";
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
    const [{ pack, dictionary }, settings] = await Promise.all([
      loadLanguage(lang),
      readSettings(),
    ]);
    const level = levelIn(settings, lang);
    const isHard = (word: string) => isAboveLevelByLemma(word, pack, level);
    const items = glossaryItems(message.line, pack, dictionary, isHard).map((item) => ({
      surface: item.surface,
      gloss: item.gloss,
      kind: item.kind,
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
      kind: "word",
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
