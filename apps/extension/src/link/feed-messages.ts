// Messages between the page script that holds the box and the background, for the shared tab
// (M8-T5a). Every one is checked on arrival. None of them carries a link secret, a room id or a
// device id: the page script only reports the film and applies the phone's commands.
import { z } from "../shared/zod";

const MAX_FILM_MS = 48 * 3_600_000;
const filmMs = z.number().finite().min(0).max(MAX_FILM_MS);
export const MAX_CUE_TEXT = 1_000;
export const MAX_CUES = 10_000;

const caps = z.strictObject({ play: z.boolean(), pause: z.boolean(), seek: z.boolean() });

/** The player now: sent on play, pause, seek, rate change and once a second while shared. */
export const feedStateSchema = z.strictObject({
  type: z.literal("link-state"),
  positionMs: filmMs,
  /** The page script's `Date.now()` when it read the position (same machine as the background). */
  sampledAt: z.number().finite(),
  rate: z.number().finite().min(0.25).max(4),
  playing: z.boolean(),
  caps,
});
export type FeedState = z.infer<typeof feedStateSchema>;

const feedCue = z.strictObject({
  s: filmMs,
  e: filmMs,
  text: z.string().max(MAX_CUE_TEXT),
  n: z.string().max(MAX_CUE_TEXT).optional(),
});

/** The subtitles in use (page track or own file with its offset, native line when there is one). */
export const feedTrackSchema = z.strictObject({
  type: z.literal("link-track"),
  title: z.string().max(200),
  lang: z.string().max(16),
  cues: z.array(feedCue).max(MAX_CUES),
});
export type FeedTrack = z.infer<typeof feedTrackSchema>;

/** The page script that holds the box asks whether its tab is shared (it then feeds). */
export const feedHelloSchema = z.strictObject({ type: z.literal("link-feed-hello") });

export const fromFeedSchema = z.discriminatedUnion("type", [
  feedStateSchema,
  feedTrackSchema,
  feedHelloSchema,
]);

/** Background → the frame that holds the box of the shared tab. */
export const toFeedSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("link-share"), on: z.boolean() }),
  z.strictObject({
    type: z.literal("link-command"),
    kind: z.enum(["play", "pause", "seek"]),
    positionMs: filmMs.optional(),
  }),
]);
export type ToFeed = z.infer<typeof toFeedSchema>;
