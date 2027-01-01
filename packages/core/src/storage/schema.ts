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
  /** Level in `targetLang`. */
  cefr: z.enum(CEFR_LEVELS),
  /** Level in other languages studied here; optional so older profiles and backups stay valid. */
  levels: z
    .partialRecord(lang, z.enum(CEFR_LEVELS))
    .refine((levels) => Object.keys(levels).length <= 50)
    .optional(),
  priorities: z.array(text(64)).max(50),
  display: z.object({
    bilingual: z.boolean(),
    fontScale: z.number().min(0.5).max(3),
    /** Size on a linked subtitle screen (M7c-T5b), apart from the phone's; absent = 1. */
    screenFontScale: z.number().min(0.5).max(3).optional(),
    /** Optional so profiles and backups from before M3-T6 stay valid; absent = on. */
    highlight: z.boolean().optional(),
    previousLine: z.boolean().optional(),
    /** Legacy (M7b-T2): no longer read; the black view is manual and never stored (M7b-T4). Kept so old profiles and backups load. */
    focus: z.boolean().optional(),
    /** How the native-language line is shown (M6-T2); optional so older profiles stay valid; absent = auto (M6-T3). */
    nativeMode: z.enum(["auto", "always", "blur", "hidden", "off"]).optional(),
    /** Subtitle mode (M7c-T1); absent = the behaviour from before the modes (native line + glossary strip). */
    subtitleMode: z.enum(["original", "native", "hardWords"]).optional(),
    /** Blind listening (M9-T2): the phone hides the lines until asked; absent = off. */
    blind: z.boolean().optional(),
  }),
  /**
   * Interface preferences (redesign, Dec 2026). Optional, and only inside this one key, so the
   * version before the redesign still opens the record: its schema drops unknown keys.
   */
  ui: z
    .object({
      /** Simple (default for new people) or advanced (everything shown). */
      mode: z.enum(["simple", "advanced"]).optional(),
      /** The one-time note "you start in advanced because you already had data" was seen. */
      modeNoticeSeen: z.boolean().optional(),
      /** First use (languages, level) finished or skipped. */
      onboarded: z.boolean().optional(),
    })
    .optional(),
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
  learningSteps: z.number().int().nonnegative().optional(),
});

export const cueSchema = z.object({
  id,
  startMs: timestamp,
  endMs: timestamp,
  text: text(1_000),
});

/** One group of primary cues shown with the aligned native-language lines (either may be empty). */
export const pairedLineSchema = z.object({
  /** Ids of the primary cues of this track, in order. */
  primaryIds: z.array(id).max(3),
  /** Text of the matching native-language cues, in order. */
  native: z.array(text(1_000)).max(3),
  /** Time overlap of the two groups (0–1); 0 for unmatched cues. */
  confidence: z.number().min(0).max(1),
});

/** The learner's-language track aligned to a primary track (M6-T1); read by the dual view (M6-T2). */
export const nativeTrackSchema = z.object({
  lang,
  source: z.object({ provider: text(64), ref: text(512) }),
  /** Offset that was added to native cue times before matching. */
  offsetMs: z.number().int().min(-86_400_000).max(86_400_000),
  lines: z.array(pairedLineSchema).max(10_000),
  createdAt: timestamp,
});

export const trackSchema = z.object({
  id, // content hash
  lang,
  source: z.object({ provider: text(64), ref: text(512) }),
  /** Display name, e.g. "Breaking Bad · S01E02"; optional for tracks saved before M3. */
  title: text(500).optional(),
  cues: z.array(cueSchema).max(10_000),
  createdAt: timestamp,
  /** Optional so tracks and backups from before M6 stay valid; absent = no native-language track. */
  native: nativeTrackSchema.optional(),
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
export type PairedLine = z.infer<typeof pairedLineSchema>;
export type NativeTrack = z.infer<typeof nativeTrackSchema>;
export type StoredTrack = z.infer<typeof trackSchema>;
export type Analysis = z.infer<typeof analysisSchema>;
