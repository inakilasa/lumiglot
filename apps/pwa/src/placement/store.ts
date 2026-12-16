// Stores the placement answers as evidence on the learner's lexemes.
import { type LumiglotDb, lexemeSchema } from "@lumiglot/core";
import { applyEvidence, lexemeId, type PlacementItem } from "@lumiglot/nlp";

/**
 * Records "known / not known" for each real word. Made-up words are skipped. Stronger evidence
 * already stored (reviews, hand marks) is kept by `applyEvidence`.
 */
export async function savePlacementEvidence(
  db: LumiglotDb,
  lang: string,
  items: readonly PlacementItem[],
  known: readonly boolean[],
  now = Date.now(),
): Promise<void> {
  const real = items.flatMap((item, i) =>
    item.rank === undefined ? [] : ([[item.word, i]] as const),
  );
  const stored = await db.lexemes.bulkGet(real.map(([word]) => lexemeId(lang, word)));
  const rows = real.flatMap(([word, i], index) => {
    const row = stored[index];
    const previous = row === undefined ? undefined : lexemeSchema.safeParse(row);
    // A stored row we cannot read is left alone rather than overwritten.
    if (previous !== undefined && !previous.success) return [];
    return [
      lexemeSchema.parse(
        applyEvidence(
          previous?.data,
          { kind: "placement", known: known[i] === true },
          { lang, lemma: word, now },
        ),
      ),
    ];
  });
  await db.lexemes.bulkPut(rows);
}
