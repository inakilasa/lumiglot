// The learner's own subtitle file for one tab (M8-T4). Kept by the background in session storage
// (gone when the browser closes or the tab closes) and validated on every read and message: the file
// is untrusted text, and so is anything that comes back from storage.
import { z } from "./zod";

export const OWN_LIMITS = {
  /** A film's .srt is ~50–150 KB; a larger file is refused before it is read. */
  maxFileBytes: 1_000_000,
  maxCues: 5_000,
  maxCueText: 1_000,
  maxName: 120,
  /** Ten hours: no film is longer. */
  maxMs: 36_000_000,
  /** How far the box may be moved by hand or by listening (both ways). */
  maxOffsetMs: 3_600_000,
} as const;

/** Frame-rate ratios we accept (a file for another cut is at most ~4 % faster or slower). */
export const timeMapSchema = z.object({
  scale: z.number().min(0.95).max(1.05),
  offsetMs: z.number().int().min(-OWN_LIMITS.maxOffsetMs).max(OWN_LIMITS.maxOffsetMs),
});
export type OwnTimeMap = z.infer<typeof timeMapSchema>;
export const IDENTITY_MAP: OwnTimeMap = { scale: 1, offsetMs: 0 };

const msSchema = z.number().int().min(0).max(OWN_LIMITS.maxMs);
export const ownCueSchema = z
  .object({
    id: z.string().max(12),
    startMs: msSchema,
    endMs: msSchema,
    text: z.string().max(OWN_LIMITS.maxCueText),
  })
  .refine((cue) => cue.endMs >= cue.startMs);

const lockPointSchema = z.object({ videoMs: msSchema, fileMs: msSchema });

export const ownRecordSchema = z.object({
  name: z.string().max(OWN_LIMITS.maxName),
  /** The page the file was chosen for (`pageKey`): another page in the same tab does not use it. */
  pageKey: z.string().max(2_100),
  cues: z.array(ownCueSchema).min(1).max(OWN_LIMITS.maxCues),
  map: timeMapSchema,
  /** The last lock found by listening, to measure a frame-rate ratio from a second one. */
  lastLock: lockPointSchema.optional(),
});
export type OwnRecord = z.infer<typeof ownRecordSchema>;

/** Where a file belongs: the page address without its #fragment (YouTube's ?v= stays). */
export function pageKey(url: string | undefined): string | null {
  if (!url || !URL.canParse(url)) return null;
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  const key = `${parsed.origin}${parsed.pathname}${parsed.search}`;
  return key.length <= 2_000 ? key : key.slice(0, 2_000);
}

export const ownKey = (tabId: number) => `own:${tabId}`;
