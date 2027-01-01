// What the plugin answers. Checked on arrival: the text comes from subtitle files.
import { z } from "zod";

export const MODES = ["off", "original", "words", "dual"] as const;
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
  originalTrack: trackIndex,
  dualTrack: trackIndex,
  wordsTrack: trackIndex,
  /** Whether the tracks for the TV were made from the subtitles chosen now. */
  tracksReady: z.boolean(),
  /** Changes when other subtitles are chosen for the film. */
  edition: z.string(),
  /** How much later than written the lines are said. */
  offsetMs: z.number(),
  /** Which of the film's audio tracks is on: first, second… */
  audioPlace: trackIndex,
  /** The server is converting the video to paint the subtitles on it. */
  painting: z.boolean(),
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
  originalSrt: z.string(),
  dualSrt: z.string().nullable(),
  wordsSrt: z.string().nullable(),
});
export type Film = z.infer<typeof filmSchema>;

export const tracksSchema = z.object({
  original: trackIndex,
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

export const ROLES = ["study", "native"] as const;
export type Role = (typeof ROLES)[number];

const trackSchema = z.object({
  key: z.string(),
  language: z.string().nullish(),
  title: z.string().nullish(),
  codec: z.string().nullish(),
  external: z.boolean(),
  forced: z.boolean(),
  hearingImpaired: z.boolean(),
  /** false: pictures of text, which cannot be studied. */
  readable: z.boolean(),
});
export type Track = z.infer<typeof trackSchema>;

const sourceSchema = z.object({
  kind: z.enum(["track", "file", "none"]),
  key: z.string(),
  name: z.string(),
  automatic: z.boolean(),
});
export type Source = z.infer<typeof sourceSchema>;

export const subtitlesSchema = z.object({
  tracks: z.array(trackSchema),
  study: sourceSchema.nullish(),
  native: sourceSchema.nullish(),
  studyLang: z.string(),
  nativeLang: z.string(),
  offsetMs: z.number(),
  canManage: z.boolean(),
  hasKey: z.boolean(),
  signedIn: z.boolean(),
  serverSearch: z.boolean(),
});
export type Subtitles = z.infer<typeof subtitlesSchema>;

export const foundSchema = z.array(
  z.object({
    id: z.string(),
    source: z.string(),
    release: z.string(),
    downloads: z.number().nullish(),
    hearingImpaired: z.boolean(),
  }),
);
export type Found = z.infer<typeof foundSchema>[number];

export const sampleSchema = z.array(z.string());
