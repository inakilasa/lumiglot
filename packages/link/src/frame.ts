import { z } from "zod";
import { MAX_FRAME_CHARS, PROTOCOL_VERSION } from "./limits.js";
import { Id } from "./protocol.js";

/**
 * What the relay sees: protocol version, opaque random sender ids, a sequence number and
 * ciphertext. No titles, subtitles, words, roles or commands.
 */
export const Frame = z.strictObject({
  v: z.number().int().min(1).max(1_000),
  /** Random device id inside this room (not linked to anything outside it). */
  from: Id,
  /** Random id of the sender's current session (new on every app start / reconnection). */
  s: Id,
  n: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  c: z
    .string()
    .min(22)
    .max(MAX_FRAME_CHARS)
    .regex(/^[A-Za-z0-9_-]+$/),
});
export type Frame = z.infer<typeof Frame>;

export type FrameError = "too-large" | "not-json" | "newer-version" | "older-version" | "invalid";

export function parseFrame(
  text: string,
): { ok: true; frame: Frame } | { ok: false; error: FrameError } {
  if (text.length > MAX_FRAME_CHARS) return { ok: false, error: "too-large" };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "not-json" };
  }
  const parsed = Frame.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid" };
  if (parsed.data.v > PROTOCOL_VERSION) return { ok: false, error: "newer-version" };
  if (parsed.data.v < PROTOCOL_VERSION) return { ok: false, error: "older-version" };
  return { ok: true, frame: parsed.data };
}

/** Additional authenticated data: binds the ciphertext to its room and header. */
export function frameAad(roomId: string, frame: Pick<Frame, "v" | "from" | "s" | "n">): string {
  return `lumiglot-link/${frame.v}|${roomId}|${frame.from}|${frame.s}|${frame.n}`;
}
