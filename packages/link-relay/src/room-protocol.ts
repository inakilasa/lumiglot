/**
 * Wire contract between the relay room (apps/relay, a Durable Object) and the browser
 * adapter (ADR-0009 §6, M7c-T3). No imports: the Worker bundles this file as it is.
 */

/** `wss://<relay>/link/v1/rooms/<room id>`. */
export const ROOM_PATH_PREFIX = "/link/v1/rooms/";

/**
 * A room id is 16 HKDF bytes in unpadded base64url: 22 characters, and the last one carries
 * only 2 meaningful bits, so it is one of A, Q, g, w (one canonical spelling per room).
 */
export const ROOM_ID = /^[A-Za-z0-9_-]{21}[AQgw]$/;

/** Same cap as `LIMITS.MAX_FRAME_CHARS` in @lumiglot/link (64 KiB of ASCII JSON). */
export const MAX_FRAME_CHARS = 64 * 1024;
/** Same cap as `LIMITS.MAX_DEVICES` in @lumiglot/link. */
export const MAX_DEVICES = 4;

/**
 * Keep-alive. The room answers it by itself (WebSocket auto-response): it never wakes the
 * Durable Object and is never forwarded. Browsers cannot send protocol-level pings.
 */
export const KEEPALIVE_PING = "ping";
export const KEEPALIVE_PONG = "pong";

/** Close codes the room uses (private range 4000–4999), so the adapter can tell them apart. */
export const CLOSE = {
  badRequest: 4400,
  idle: 4408,
  full: 4409,
  tooBig: 4413,
  tooFast: 4429,
} as const;

export type RoomCloseReason = keyof typeof CLOSE;

export function closeReasonOf(code: number): RoomCloseReason | null {
  for (const [reason, value] of Object.entries(CLOSE)) {
    if (value === code) return reason as RoomCloseReason;
  }
  return null;
}
