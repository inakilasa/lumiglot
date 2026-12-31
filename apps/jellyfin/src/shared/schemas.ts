// What the plugin answers. Checked on arrival: the text comes from subtitle files.
import { z } from "zod";

export const MODES = ["off", "dual", "words"] as const;
export type Mode = (typeof MODES)[number];

const trackIndex = z.number().int().nullish();

export const screenSchema = z.object({
  id: z.string(),
  device: z.string(),
  app: z.string(),
  itemId: z.string(),
  title: z.string(),
  /** Language being studied. */
  lang: z.string(),
  positionMs: z.number(),
  durationMs: z.number(),
  paused: z.boolean(),
  canSeek: z.boolean(),
  canControl: z.boolean(),
  hasLayer: z.boolean(),
  /** null: nobody has chosen yet on this screen. */
  mode: z.enum(MODES).nullish(),
  word: z.string().nullish(),
  meaning: z.string().nullish(),
  subtitle: trackIndex,
  dualTrack: trackIndex,
  wordsTrack: trackIndex,
  /** Which of the film's audio tracks is on: first, second… */
  audioPlace: trackIndex,
});
export type Screen = z.infer<typeof screenSchema>;
export const screensSchema = z.array(screenSchema);

const wordSchema = z.object({ key: z.string(), surface: z.string(), gloss: z.string() });
export type Word = z.infer<typeof wordSchema>;
export const wordsSchema = z.array(wordSchema);

const lineSchema = z.object({
  startMs: z.number(),
  endMs: z.number(),
  text: z.string(),
  native: z.string(),
  words: wordsSchema,
});
export type Line = z.infer<typeof lineSchema>;

export const filmSchema = z.object({
  lines: z.array(lineSchema),
  keyWords: z.array(wordSchema.extend({ sentence: z.string(), startMs: z.number() })),
  difficulty: z.enum(["easy", "medium", "hard", "veryHard"]).nullable(),
  dualSrt: z.string().nullable(),
  wordsSrt: z.string().nullable(),
});
export type Film = z.infer<typeof filmSchema>;

export const tracksSchema = z.object({
  dual: trackIndex,
  words: trackIndex,
  audio: z.array(z.number().int()),
});

const savedSchema = z.object({
  id: z.string(),
  lang: z.string(),
  text: z.string(),
  meaning: z.string(),
  sentence: z.string(),
  title: z.string(),
  timestampMs: z.number(),
  createdAt: z.number(),
});
export type SavedWord = z.infer<typeof savedSchema>;

export const wordListSchema = z.object({ saved: z.array(savedSchema), known: z.array(z.string()) });
export type WordList = z.infer<typeof wordListSchema>;
