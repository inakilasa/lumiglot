// Review queue and answers: saved items are the cards' content, `cards` holds only the schedule.
import {
  type Card,
  cardSchema,
  type LumiglotDb,
  lexemeSchema,
  type SavedItem,
} from "@lumiglot/core";
import { applyEvidence, lexemeId } from "@lumiglot/nlp";
import { type Grade, isDue, newCard, reviewCard } from "@lumiglot/srs";
import { listSaved } from "../saved/store";

/** Cards shown in one sitting; the rest wait for the next one. */
export const SESSION_SIZE = 20;

export interface DueCard {
  item: SavedItem;
  card: Card;
}

const LETTER = /[\p{L}\p{N}]/u;

/** Where `text` is in `line`: as whole words if possible ("he" is not the one inside "the"). */
function findText(line: string, text: string): number {
  const first = line.indexOf(text);
  for (let at = first; at >= 0 && text !== ""; at = line.indexOf(text, at + 1)) {
    if (!LETTER.test(line[at - 1] ?? "") && !LETTER.test(line[at + text.length] ?? "")) return at;
  }
  return first;
}

/** The line with the studied text hidden. Falls back to the whole line when the text is not in it. */
export function clozeSentence(item: Pick<SavedItem, "sentence" | "text">, blank = "_____"): string {
  const index = findText(item.sentence.toLowerCase(), item.text.toLowerCase());
  if (index < 0 || item.text === "") return item.sentence;
  return item.sentence.slice(0, index) + blank + item.sentence.slice(index + item.text.length);
}

/**
 * Due cards, most overdue first. Saved items without a card yet count as new and due now;
 * a stored card that fails validation is treated as new rather than blocking the review.
 */
export async function listDue(
  db: LumiglotDb,
  now = Date.now(),
  limit = SESSION_SIZE,
): Promise<DueCard[]> {
  const items = await listSaved(db);
  const rows = await db.cards.bulkGet(items.map((item) => item.id));
  const due = items.flatMap((item, i): DueCard[] => {
    const parsed = rows[i] === undefined ? undefined : cardSchema.safeParse(rows[i]);
    const card = parsed?.success ? parsed.data : newCard(item.id, now);
    return isDue(card, now) ? [{ item, card }] : [];
  });
  return due.sort((a, b) => a.card.due - b.card.due).slice(0, limit);
}

/** Saves the new schedule and, for single words, feeds the answer to the known-word model. */
export async function answerCard(
  db: LumiglotDb,
  due: DueCard,
  grade: Grade,
  now = Date.now(),
): Promise<Card> {
  const next = cardSchema.parse(reviewCard(due.card, grade, now));
  await db.transaction("rw", db.cards, db.lexemes, async () => {
    await db.cards.put(next);
    if (due.item.kind !== "word") return;
    const lemma = due.item.text;
    const stored = await db.lexemes.get(lexemeId(due.item.lang, lemma));
    const previous = stored === undefined ? undefined : lexemeSchema.safeParse(stored);
    if (previous !== undefined && !previous.success) return; // unreadable row: leave it alone
    const lexeme = applyEvidence(
      previous?.data,
      { kind: "review", grade },
      { lang: due.item.lang, lemma, now },
    );
    await db.lexemes.put(lexemeSchema.parse(lexeme));
  });
  return next;
}
