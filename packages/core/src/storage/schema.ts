import { z } from "zod";
import { boundedJson } from "./json-value";

// Every record stored in IndexedDB or read from a backup file is validated with these schemas.
// Limits keep a hostile backup from exhausting memory.
const id = z.string().min(1).max(512);
const lang = z.string().regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})?$/);
const text = (max: number) => z.string().max(max);
const timestamp = z.number().int().nonnegative();

export const CEFR_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;

export const profileSchema = z.object({
  id,
  targetLang: lang,
  nativeLang: lang,
  cefr: z.enum(CEFR_LEVELS),
  priorities: z.array(text(64)).max(50),
  display: z.object({
    bilingual: z.boolean(),
    fontScale: z.number().min(0.5).max(3),
    /** Optional so profiles and backups from before M3-T6 stay valid; absent = on. */
    highlight: z.boolean().optional(),
    previousLine: z.boolean().optional(),
  }),
});

export const lexemeSchema = z.object({
  id, // `${lang}:${lemma}`
  lang,
  lemma: text(200),
  status: z.enum(["new", "learning", "known", "ignored"]),
  evidence: z.number().int().min(0).max(1_000_000),
  /** The learner set `status` by hand (M4-T4); optional so older rows and backups stay valid. */
  explicit: z.boolean().optional(),
  updatedAt: timestamp,
});

export const titleRefSchema = z.object({
  title: text(300),
  tmdbId: z.number().int().positive().optional(),
  season: z.number().int().nonnegative().optional(),
  episode: z.number().int().nonnegative().optional(),
});

export const savedItemSchema = z.object({
  id,
  lang,
  kind: z.enum(["word", "phrase"]),
  text: text(500),
  sentence: text(2_000),
  titleRef: titleRefSchema.optional(),
  timestampMs: timestamp.optional(),
  note: text(2_000).optional(),
  createdAt: timestamp,
});

export const cardSchema = z.object({
  id, // same id as the saved item it reviews
  due: timestamp,
  stability: z.number().nonnegative(),
  difficulty: z.number().nonnegative(),
  reps: z.number().int().nonnegative(),
  lapses: z.number().int().nonnegative(),
  state: z.enum(["new", "learning", "review", "relearning"]),
  lastReview: timestamp.optional(),
  /** FSRS position inside the (re)learning steps (M4-T6); optional so older rows stay valid; absent = 0. */
  learningSteps: z.number().int().nonnegative().max(100).optional(),
});

export const cueSchema = z.object({
  id,
  startMs: timestamp,
  endMs: timestamp,
  text: text(1_000),
});

export const trackSchema = z.object({
  id, // content hash
  lang,
  source: z.object({ provider: text(64), ref: text(512) }),
  /** Display name, e.g. "Breaking Bad · S01E02"; optional for tracks saved before M3. */
  title: text(500).optional(),
  cues: z.array(cueSchema).max(10_000),
  createdAt: timestamp,
});

/** Cached LLM output (stop markers etc.). `data` is re-validated by its consumer before use. */
export const analysisSchema = z.object({
  id, // `${trackId}:${promptVersion}:${level}`
  trackId: id,
  promptVersion: z.number().int().positive(),
  level: z.enum(CEFR_LEVELS),
  data: boundedJson,
  createdAt: timestamp,
});

export type Profile = z.infer<typeof profileSchema>;
export type Lexeme = z.infer<typeof lexemeSchema>;
export type TitleRef = z.infer<typeof titleRefSchema>;
export type SavedItem = z.infer<typeof savedItemSchema>;
export type Card = z.infer<typeof cardSchema>;
export type StoredTrack = z.infer<typeof trackSchema>;
export type Analysis = z.infer<typeof analysisSchema>;
