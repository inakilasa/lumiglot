import { MAX_MESSAGE_BYTES, PROTOCOL_VERSION } from "./limits.js";
import { MESSAGE_TYPES, Message } from "./protocol.js";

export type DecodeError =
  | "too-large"
  | "not-json"
  | "no-version"
  | "newer-version"
  | "older-version"
  | "unknown-type"
  | "invalid";

export type Decoded = { ok: true; message: Message } | { ok: false; error: DecodeError };

/** Plaintext of one message: `{"v":1,"t":...}`. */
export function encodeMessage(message: Message): string {
  const text = JSON.stringify({ v: PROTOCOL_VERSION, ...message });
  if (utf8Length(text) > MAX_MESSAGE_BYTES) throw new RangeError("link message too large");
  return text;
}

/**
 * Untrusted plaintext (after decryption) → message, never throws.
 * Version is checked before the schema so a newer peer gets a clear reason, not "invalid".
 */
export function decodeMessage(text: string): Decoded {
  if (text.length > MAX_MESSAGE_BYTES) return { ok: false, error: "too-large" };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "not-json" };
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { ok: false, error: "invalid" };
  }
  const { v, ...rest } = raw as Record<string, unknown>;
  if (typeof v !== "number" || !Number.isInteger(v)) return { ok: false, error: "no-version" };
  if (v > PROTOCOL_VERSION) return { ok: false, error: "newer-version" };
  if (v < PROTOCOL_VERSION) return { ok: false, error: "older-version" };
  if (!(MESSAGE_TYPES as readonly unknown[]).includes(rest.t)) {
    return { ok: false, error: "unknown-type" };
  }
  const parsed = Message.safeParse(rest);
  return parsed.success ? { ok: true, message: parsed.data } : { ok: false, error: "invalid" };
}

const encoder = new TextEncoder();
export function utf8Length(text: string): number {
  return encoder.encode(text).length;
}
