// Messages of the own-file and listening features (M8-T4). Every one is validated where it arrives.
// Only speech-activity values (0..1 per 20 ms) ever travel; sound never leaves the offscreen document.
import { OWN_LIMITS, ownCueSchema, timeMapSchema } from "./own-subs";
import { z } from "./zod";

const tabId = z.number().int().min(0);
const session = z.string().regex(/^[a-z0-9-]{1,40}$/);
/** At most 4 s of frames per message. */
const values = z.array(z.number().min(0).max(1)).max(200);
const wallMs = z.number().finite().min(0);

export const LISTEN_ENDS = [
  "locked",
  "notFound",
  "paused",
  "protected",
  /** A frame the extension cannot look at appeared (docs/adr/0014). */
  "frames",
  "stopped",
  "lost",
] as const;
const listenEnd = z.enum(LISTEN_ENDS);

/** Extension pages (popup, subtitle page) -> background. */
export const ownPageMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("own-set"),
    tabId,
    name: z.string().max(OWN_LIMITS.maxName),
    cues: z.array(ownCueSchema).min(1).max(OWN_LIMITS.maxCues),
  }),
  z.object({ type: z.literal("own-clear"), tabId }),
  z.object({ type: z.literal("listen-start"), tabId }),
  z.object({ type: z.literal("listen-stop"), tabId }),
]);
export type OwnPageMessage = z.infer<typeof ownPageMessageSchema>;

export const LISTEN_PROBLEMS = [
  "unsupported",
  "noFile",
  "protected",
  "noVideo",
  /** Part of the page comes from a site the extension cannot look at (docs/adr/0014). */
  "frames",
  "denied",
  "failed",
] as const;
export const listenStartReplySchema = z.object({
  ok: z.boolean(),
  problem: z.enum(LISTEN_PROBLEMS).optional(),
});
export type ListenStartReply = z.infer<typeof listenStartReplySchema>;

/** Background -> offscreen document. */
export const captureCommandSchema = z.discriminatedUnion("type", [
  z.object({
    target: z.literal("offscreen"),
    type: z.literal("capture-start"),
    session,
    /** null only in the end-to-end build (a fake microphone instead of the tab). */
    // null: the e2e build's fake microphone only; refused in real builds.
    streamId: z
      .string()
      .min(1)
      .max(500)
      .nullable()
      .refine((id) => id !== null || __FAKE_CAPTURE__),
  }),
  z.object({ target: z.literal("offscreen"), type: z.literal("capture-stop") }),
]);
export type CaptureCommand = z.infer<typeof captureCommandSchema>;

/** Offscreen document -> background. */
export const captureReportSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("capture-frames"), session, endWallMs: wallMs, values }),
  z.object({ type: z.literal("capture-ended"), session }),
]);
export type CaptureReport = z.infer<typeof captureReportSchema>;

/** Page script -> background (answered only for sites the user turned on). */
export const pageRequestSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("own-get") }),
  z.object({
    type: z.literal("own-map"),
    map: timeMapSchema,
    lastLock: z
      .object({ videoMs: z.number().int().min(0), fileMs: z.number().int().min(0) })
      .optional(),
  }),
  z.object({ type: z.literal("listen-stop"), reason: listenEnd }),
]);
export type PageRequest = z.infer<typeof pageRequestSchema>;

/** Background -> page script. */
export const toPageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("own-changed") }),
  z.object({ type: z.literal("listen-begin") }),
  z.object({ type: z.literal("listen-frames"), endWallMs: wallMs, values }),
  z.object({ type: z.literal("listen-ended"), reason: listenEnd }),
]);
export type ToPage = z.infer<typeof toPageSchema>;

/** Popup -> page script (own file controls). */
export const ownControlSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("own-nudge"), deltaMs: z.number().int().min(-60_000).max(60_000) }),
  z.object({ type: z.literal("own-line-now"), id: z.string().max(12) }),
  z.object({ type: z.literal("own-lines") }),
]);
export type OwnControl = z.infer<typeof ownControlSchema>;

export const ownLinesReplySchema = z.object({
  lines: z
    .array(z.object({ id: z.string().max(12), text: z.string().max(OWN_LIMITS.maxCueText) }))
    .max(20),
  next: z.number().int().min(0).max(20),
});
export type OwnLinesReply = z.infer<typeof ownLinesReplySchema>;

/** What the page tells the popup about the own file and listening (part of the status). */
export const ownStatusSchema = z.object({
  own: z.object({ name: z.string().max(OWN_LIMITS.maxName), map: timeMapSchema }).nullable(),
  hasVideo: z.boolean(),
  protectedVideo: z.boolean(),
  listen: z
    .object({
      phase: z.enum(["listening", "found", "notFound", "ended"]),
      heardMs: z.number().min(0),
      waiting: z.enum(["paused", "rate", "seeking"]).nullable(),
      end: listenEnd.optional(),
    })
    .nullable(),
});
export type OwnStatus = z.infer<typeof ownStatusSchema>;
