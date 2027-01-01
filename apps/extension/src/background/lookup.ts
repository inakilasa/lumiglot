// Answers from the content script: dictionary entries for a clicked word, glosses of the hard
// words in a line, saving a word. Everything it gets is untrusted and was validated by the caller.
import { glossaryItems, isAboveLevelByLemma, lookupSelection } from "@lumiglot/nlp";
import {
  type DataMessage,
  type GlossesReply,
  type LookupReply,
  MAX_GLOSSES,
} from "../shared/messages";
import { saveWord } from "../shared/saved";
import { readSettings } from "../shared/settings";
import { isEnglish, loadEnglish } from "./data";

export async function lookup(message: Extract<DataMessage, { type: "lookup" }>) {
  const reply = async (): Promise<LookupReply> => {
    if (!isEnglish(message.lang)) return { status: "unavailable", results: [] };
    try {
      const { pack, dictionary } = await loadEnglish();
      const found = lookupSelection(dictionary, pack, message.line, message.from, message.to);
      return {
        status: "ready",
        results: found.map((entry) => ({
          term: entry.term,
          kind: entry.kind,
          text: entry.text,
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
  if (!isEnglish(message.lang)) return { status: "unavailable", items: [] };
  try {
    const [{ pack, dictionary }, settings] = await Promise.all([loadEnglish(), readSettings()]);
    const isHard = (word: string) => isAboveLevelByLemma(word, pack, settings.level);
    const found = glossaryItems(message.line, pack, dictionary, isHard, settings.level);
    const items = found
      .slice(0, MAX_GLOSSES)
      .map(({ surface, gloss, kind }) => ({ surface, gloss, kind }));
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
