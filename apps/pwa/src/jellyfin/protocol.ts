// The narrow protocol between the app and the sandboxed Jellyfin bridge frame (ADR-0017 §2).
// Only these calls exist: no generic fetch. Both sides parse every message with these schemas.
import { z } from "zod";

export const BRIDGE_VERSION = 1;
/** First message of the frame to its parent; the app answers by transferring a MessagePort. */
export const READY = { t: "lumiglot-jellyfin-ready", v: BRIDGE_VERSION } as const;
/** A fresh random value per frame, given in the frame's URL fragment and echoed in `ready`. */
export const NONCE = /^[0-9a-f]{32}$/;
export const PORT_OFFER = { t: "lumiglot-jellyfin-port", v: BRIDGE_VERSION } as const;
export const readySchema = z.strictObject({
  t: z.literal(READY.t),
  v: z.literal(BRIDGE_VERSION),
  n: z.string().regex(NONCE),
});
export const portOfferSchema = z.strictObject({
  t: z.literal(PORT_OFFER.t),
  v: z.literal(BRIDGE_VERSION),
});

/** Header-safe: no quotes, commas or line breaks can reach the header. */
const label = z.string().regex(/^[A-Za-z0-9 ()._-]{1,60}$/);
/** The client part of the `Authorization: MediaBrowser …` header. Never holds a password. */
export const authSchema = z.strictObject({
  deviceId: z.string().regex(/^[a-z0-9]{16,64}$/),
  device: label,
  version: z.string().regex(/^[0-9.]{1,20}$/),
  token: z
    .string()
    .regex(/^[A-Za-z0-9._-]{8,200}$/)
    .optional(),
});
export type BridgeAuth = z.infer<typeof authSchema>;

const base = z.string().min(8).max(300);
const id = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const secret = z.string().regex(/^[A-Za-z0-9]{16,128}$/);
export const sessionIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
export const commandSchema = z.enum(["Pause", "Unpause", "Seek"]);
export type BridgeCommand = z.infer<typeof commandSchema>;
/** What the Lumiglot plugin of the server, when there is one, makes the TV show. */
export const screenModeSchema = z.enum(["original", "dual", "words"]);
export type ScreenMode = z.infer<typeof screenModeSchema>;
/** 100 ns ticks; at most a 1000-hour film. */
const ticks = z.number().int().nonnegative().max(36_000_000_000_000_000);

export const requestSchema = z.discriminatedUnion("op", [
  z.strictObject({ id, op: z.literal("publicInfo"), base }),
  z.strictObject({ id, op: z.literal("time"), base, legacy: z.boolean(), auth: authSchema }),
  z.strictObject({ id, op: z.literal("qcEnabled"), base }),
  z.strictObject({ id, op: z.literal("qcInitiate"), base, auth: authSchema }),
  z.strictObject({ id, op: z.literal("qcCheck"), base, auth: authSchema, secret }),
  z.strictObject({ id, op: z.literal("qcAuth"), base, auth: authSchema, secret }),
  z.strictObject({ id, op: z.literal("sessions"), base, auth: authSchema }),
  z.strictObject({
    id,
    op: z.literal("command"),
    base,
    auth: authSchema,
    sessionId: sessionIdSchema,
    command: commandSchema,
    ticks: ticks.optional(),
  }),
  z.strictObject({
    id,
    op: z.literal("screenMode"),
    base,
    auth: authSchema,
    sessionId: sessionIdSchema,
    mode: screenModeSchema,
  }),
  z.strictObject({ id, op: z.literal("logout"), base, auth: authSchema }),
]);
export type BridgeRequest = z.infer<typeof requestSchema>;
/** A request without its id: what the app's client asks for. */
export type BridgeCall = BridgeRequest extends infer R
  ? R extends { id: number }
    ? Omit<R, "id">
    : never
  : never;

export const bridgeErrorSchema = z.enum([
  "bad-request",
  "network",
  "timeout",
  "too-big",
  "bad-json",
]);
export type BridgeError = z.infer<typeof bridgeErrorSchema>;

export const replySchema = z.union([
  z.strictObject({
    id,
    ok: z.literal(true),
    status: z.number().int().min(100).max(599),
    /** Parsed JSON (or null for an empty body); the app validates it per call. */
    body: z.unknown(),
  }),
  z.strictObject({ id, ok: z.literal(false), error: bridgeErrorSchema }),
]);
export type BridgeReply = z.infer<typeof replySchema>;
