import { z } from "zod";

/**
 * Rendezvous messages (M7c-T4b). Plaintext JSON on the relay: they hold only random ids,
 * ephemeral public keys, a commitment, MACs and the room secret sealed under a key the relay
 * cannot know. Every field has an exact shape; unknown keys are refused.
 */
export const PAIRING_VERSION = 1;
export const MAX_PAIRING_FRAME = 512;

const Id = z.string().regex(/^[A-Za-z0-9_-]{21}[AQgw]$/); // 16 random bytes
const Bytes32 = z.string().regex(/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/);
/** 32-byte secret + 16-byte GCM tag = 48 bytes = 64 characters. */
const Box48 = z.string().regex(/^[A-Za-z0-9_-]{64}$/);

export const ABORT_REASONS = ["no", "cancel", "expired", "crowded", "tampered"] as const;
export type AbortReason = (typeof ABORT_REASONS)[number];

const base = { v: z.literal(PAIRING_VERSION), from: Id };

export const PairingMessage = z.discriminatedUnion("t", [
  /** Shower → room, repeated: "I show this code", commitment to its public key. */
  z.strictObject({ ...base, t: z.literal("commit"), c: Bytes32 }),
  /** Enterer → shower: its public key (sent only after it saw a commitment). */
  z.strictObject({ ...base, t: z.literal("key"), to: Id, pk: Bytes32 }),
  /** Shower → enterer: the public key it committed to. */
  z.strictObject({ ...base, t: z.literal("reveal"), to: Id, pk: Bytes32 }),
  /** Either side, after its user said the numbers match. */
  z.strictObject({ ...base, t: z.literal("confirm"), to: Id, mac: Bytes32 }),
  /** Shower → enterer, once both users confirmed: the room secret, sealed. */
  z.strictObject({ ...base, t: z.literal("secret"), to: Id, box: Box48 }),
  /** Enterer → shower: secret received and opened. */
  z.strictObject({ ...base, t: z.literal("done"), to: Id, mac: Bytes32 }),
  /** Either side: this pairing is over (unauthenticated: it can only stop a pairing). */
  z.strictObject({ ...base, t: z.literal("abort"), to: Id, why: z.enum(ABORT_REASONS) }),
]);
export type PairingMessage = z.infer<typeof PairingMessage>;
type Type = PairingMessage["t"];
export type PairingMessageOf<T extends Type> = Extract<PairingMessage, { t: T }>;
/** A message to send: the version is added by `encodePairing`. */
export type Outgoing = DistributiveOmit<PairingMessage, "v">;
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

export function encodePairing(message: Outgoing): string {
  return JSON.stringify({ v: PAIRING_VERSION, ...message });
}

/** Untrusted frame → message or null. Never throws. */
export function decodePairing(text: string): PairingMessage | null {
  if (text.length > MAX_PAIRING_FRAME) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  const parsed = PairingMessage.safeParse(raw);
  return parsed.success ? parsed.data : null;
}
