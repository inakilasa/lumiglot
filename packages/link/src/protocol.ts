import { z } from "zod";
import { MAX_CHUNKS, MAX_CUE_TEXT, PROTOCOL_VERSION } from "./limits.js";

/** Everything a device can be in a room. One device may hold several (listen + remote). */
export const ROLES = ["source", "screen", "remote"] as const;
export type Role = (typeof ROLES)[number];

const b64 = (bytes: number) =>
  z
    .string()
    .length(Math.ceil((bytes * 8) / 6))
    .regex(/^[A-Za-z0-9_-]+$/);
/** Random 16-byte ids (device, session, challenge, command), base64url. */
export const Id = b64(16);
const ms = z.number().finite().min(-1e13).max(1e13);
const filmMs = z
  .number()
  .finite()
  .min(0)
  .max(48 * 3_600_000);
const seq = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const term = z.number().int().min(0).max(1e9);

/** What the source lets remotes do. A TV channel source declares none. */
export const Capabilities = z.strictObject({
  play: z.boolean(),
  pause: z.boolean(),
  seek: z.boolean(),
});
export type Capabilities = z.infer<typeof Capabilities>;
export const NO_CAPABILITIES: Capabilities = { play: false, pause: false, seek: false };

const Hello = z.strictObject({
  t: z.literal("hello"),
  challenge: Id,
  /** Answer to one device's hello (absent = discovery broadcast, everyone answers). */
  to: Id.optional(),
  /** That device's challenge: proves this sender session is live, not a replay. */
  echo: Id.optional(),
  /** The sender already counts the addressee as live (false = "please answer me"). */
  live: z.boolean(),
  roles: z.array(z.enum(ROLES)).max(3),
  label: z.string().max(40),
});

/** Clock ping addressed to one device (the room is a broadcast); only it answers. */
const Ping = z.strictObject({ t: z.literal("ping"), id: Id, to: Id, t0: ms });
const Pong = z.strictObject({ t: z.literal("pong"), id: Id, to: Id, t0: ms, t1: ms, t2: ms });

/** A device asks to own film time. Higher term wins; equal terms: smaller device id wins. */
const Claim = z.strictObject({ t: z.literal("claim"), term });
const Release = z.strictObject({ t: z.literal("release"), term });

const TrackRef = z.strictObject({
  /** Content hash chosen by the source (opaque to the protocol). */
  id: z.string().min(1).max(64),
  title: z.string().max(200),
  lang: z.string().max(16),
});

/** Film time at a source-clock instant. Sent on change + sparse keep-alive only. */
const Anchor = z.strictObject({
  t: z.literal("anchor"),
  term,
  rev: seq,
  positionMs: filmMs,
  rate: z.number().min(0.25).max(4),
  playing: z.boolean(),
  /** Source clock (ms) at which `positionMs` was true. */
  at: ms,
  /** True for a seek, a large jump, play/pause or a rate change: followers snap, not glide. */
  jump: z.boolean(),
  caps: Capabilities,
  track: TrackRef.nullable(),
  /** The source is looking for the film position again: screens hold their subtitles. */
  held: z.boolean().optional(),
});

export const COMMAND_KINDS = ["play", "pause", "seek"] as const;
const Command = z.strictObject({
  t: z.literal("cmd"),
  id: Id,
  /** Per remote session, strictly increasing: the source ignores older ones. */
  seq,
  term,
  kind: z.enum(COMMAND_KINDS),
  positionMs: filmMs.optional(),
  /** Remote's estimate of the source clock when it was issued. */
  issuedAt: ms,
  ttlMs: z.number().int().min(100).max(10_000),
});

export const REJECT_REASONS = [
  "not-supported",
  "out-of-order",
  "expired",
  "stale-term",
  "not-source",
  "bad-request",
] as const;
const Ack = z.strictObject({
  t: z.literal("ack"),
  id: Id,
  ok: z.boolean(),
  reason: z.enum(REJECT_REASONS).optional(),
});

export const WireCue = z.strictObject({
  s: filmMs,
  e: filmMs,
  text: z.string().max(MAX_CUE_TEXT),
  /** The same line in the learner's language, when the source has it (M7c-T5; optional). */
  n: z.string().max(MAX_CUE_TEXT).optional(),
});
export type WireCue = z.infer<typeof WireCue>;

/** A screen asks for a track; `parts` = only the chunks it is still missing. */
const CuesRequest = z.strictObject({
  t: z.literal("cues?"),
  track: z.string().min(1).max(64),
  parts: z.array(z.number().int().min(0).max(MAX_CHUNKS)).max(MAX_CHUNKS).optional(),
});
const Cues = z.strictObject({
  t: z.literal("cues"),
  track: z.string().min(1).max(64),
  part: z.number().int().min(0).max(MAX_CHUNKS),
  parts: z.number().int().min(1).max(MAX_CHUNKS),
  cues: z.array(WireCue).max(2_000),
});

const Bye = z.strictObject({ t: z.literal("bye") });

export const MESSAGE_TYPES = [
  "hello",
  "ping",
  "pong",
  "claim",
  "release",
  "anchor",
  "cmd",
  "ack",
  "cues?",
  "cues",
  "bye",
] as const;

export const Message = z.discriminatedUnion("t", [
  Hello,
  Ping,
  Pong,
  Claim,
  Release,
  Anchor,
  Command,
  Ack,
  CuesRequest,
  Cues,
  Bye,
]);
export type Message = z.infer<typeof Message>;
export type MessageOf<T extends Message["t"]> = Extract<Message, { t: T }>;
export type AnchorMessage = MessageOf<"anchor">;
export type CommandMessage = MessageOf<"cmd">;
export type RejectReason = (typeof REJECT_REASONS)[number];
export type TrackRef = z.infer<typeof TrackRef>;

export { PROTOCOL_VERSION };
