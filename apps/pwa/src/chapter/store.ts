// What «prepare» and «review this chapter» read and write in the study database.
import {
  cardSchema,
  type LumiglotDb,
  lexemeSchema,
  listHistory,
  type SavedItem,
  type StoredTrack,
  trackSchema,
} from "@lumiglot/core";
import {
  applyEvidence,
  type CefrLevel,
  type Dictionary,
  type KeyWord,
  keyWords,
  type LanguagePack,
  lemmaKey,
  lexemeId,
  lexemeMap,
} from "@lumiglot/nlp";
import { type Grade, isDue, newCard } from "@lumiglot/srs";
import { answerCard } from "../review/store";
import { listSaved, saveItem } from "../saved/store";

/** Saved titles have their spaces collapsed (see `newSavedItem`). */
const titleKey = (title: string | undefined) => (title ?? "").replace(/\s+/g, " ").trim();

/** "rabbits" → "rabbit"; "turned it off" → "turn off", but not the expressions inside a longer phrase. */
function baseForms({ kind, text }: SavedItem, pack: LanguagePack): string[] {
  const tokens = pack.tokenize(text);
  if (kind === "word") return tokens.slice(0, 1).map((token) => pack.lemma(token));
  const whole = pack.findMwes(tokens).filter((m) => m.start === 0 && m.end === tokens.length);
  return whole.map((mwe) => mwe.canonical);
}

/** Words to learn before this film, worked out from what this learner knows and has saved. */
export async function loadKeyWords(
  db: LumiglotDb,
  track: Pick<StoredTrack, "lang" | "cues">,
  pack: LanguagePack,
  dictionary: Dictionary,
  level: CefrLevel,
): Promise<KeyWord[]> {
  const rows = await db.lexemes.where("lang").equals(track.lang).toArray();
  const lexemes = rows.flatMap((row) => {
    const parsed = lexemeSchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
  const items = (await listSaved(db)).filter((item) => item.lang === track.lang);
  const saved = items.flatMap((item) => {
    return [item.text, ...baseForms(item, pack)].map(lemmaKey);
  });
  return keyWords(track.cues, pack, dictionary, {
    level,
    lexemes: lexemeMap(track.lang, lexemes),
    saved: new Set(saved),
  });
}

export interface CatalogTitle {
  providerId: string;
  catalogId: string;
  /** Only this episode; absent = the film, or the last episode opened of a series. */
  episode?: { season: number; number: number } | undefined;
}

/** The subtitles of a title already on this device. Never downloads: downloads are few per day. */
export async function storedTrackOf(
  db: LumiglotDb,
  { providerId, catalogId, episode }: CatalogTitle,
): Promise<StoredTrack | null> {
  const entry = (await listHistory(db)).find(
    (row) =>
      row.providerId === providerId &&
      row.catalogId === catalogId &&
      (episode === undefined ||
        (row.episode?.season === episode.season && row.episode.number === episode.number)),
  );
  if (!entry) return null;
  const parsed = trackSchema.safeParse(await db.tracks.get(entry.trackId));
  return parsed.success ? parsed.data : null;
}

/** To learn: saved with its line, like a word tapped in the player. */
export function learnKeyWord(
  db: LumiglotDb,
  track: Pick<StoredTrack, "lang" | "title">,
  word: KeyWord,
): Promise<SavedItem> {
  return saveItem(db, {
    lang: track.lang,
    kind: word.kind === "word" ? "word" : "phrase",
    text: word.surface,
    sentence: word.cue.text,
    title: track.title,
    timestampMs: word.cue.startMs,
  });
}

/** Already known: never offered again. */
export async function markKnown(
  db: LumiglotDb,
  lang: string,
  lemma: string,
  now = Date.now(),
): Promise<void> {
  await db.transaction("rw", db.lexemes, async () => {
    const row = await db.lexemes.get(lexemeId(lang, lemma));
    const stored = lexemeSchema.safeParse(row);
    if (row !== undefined && !stored.success) return; // unreadable row: leave it alone
    const next = applyEvidence(
      stored.success ? stored.data : undefined,
      { kind: "mark", status: "known" },
      { lang, lemma, now },
    );
    await db.lexemes.put(lexemeSchema.parse(next));
  });
}

/** What was saved from this film or episode (before or while watching). */
export async function chapterItems(
  db: LumiglotDb,
  track: Pick<StoredTrack, "lang" | "title">,
): Promise<SavedItem[]> {
  const title = titleKey(track.title);
  if (title === "") return [];
  const items = await listSaved(db);
  return items.filter(
    (item) => item.lang === track.lang && titleKey(item.titleRef?.title) === title,
  );
}

/**
 * An answer of the quiz counts as a review when the card is due (a new one always is); before its
 * day it changes nothing, so repeating the quiz never stretches the schedule. Returns if it counted.
 */
export async function answerQuiz(
  db: LumiglotDb,
  item: SavedItem,
  right: boolean,
  now = Date.now(),
): Promise<boolean> {
  const parsed = cardSchema.safeParse(await db.cards.get(item.id));
  const card = parsed.success ? parsed.data : newCard(item.id, now);
  if (!isDue(card, now)) return false;
  const grade: Grade = right ? 3 : 1;
  await answerCard(db, { item, card }, grade, now);
  return true;
}
