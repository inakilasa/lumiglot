// Which room requests the Worker passes to a room (ADR-0009, M7c-T3). Runtime-free.
import { ROOM_ID, ROOM_PATH_PREFIX, type RoomCloseReason } from "@lumiglot/link-relay/protocol";
import type { RelayConfig } from "../config";
import type { ClientAttempts } from "./client-attempts";

export type RoomDecision =
  | { kind: "http"; status: number; message: string }
  /** Upgrade, then close at once with this reason: the only answer a browser can read. */
  | { kind: "refuse"; reason: RoomCloseReason }
  | { kind: "room"; roomId: string };

export function isRoomRequest(request: Request): boolean {
  return new URL(request.url).pathname.startsWith(ROOM_PATH_PREFIX);
}

/**
 * Browsers do not apply CORS to WebSockets, so the Origin of the upgrade is checked here.
 * This keeps other web pages from using the relay through a visitor's browser; it is not
 * authentication (a non-browser client can send any Origin). Rooms are protected by
 * end-to-end encryption, not by this check.
 */
export function roomDecision(
  request: Request,
  config: RelayConfig,
  attempts: ClientAttempts,
  now: number,
): RoomDecision {
  if (!config.roomsEnabled) return { kind: "http", status: 404, message: "not found" };
  const origin = request.headers.get("Origin");
  if (origin === null || !config.linkOrigins.includes(origin)) {
    return { kind: "http", status: 403, message: "origin not allowed" };
  }
  const upgrade = request.headers.get("Upgrade")?.toLowerCase() === "websocket";
  if (request.method !== "GET" || !upgrade) {
    return { kind: "http", status: 426, message: "expected a WebSocket upgrade" };
  }
  const url = new URL(request.url);
  const roomId = url.pathname.slice(ROOM_PATH_PREFIX.length);
  if (!ROOM_ID.test(roomId) || url.search !== "") return { kind: "refuse", reason: "badRequest" };
  const client = request.headers.get("CF-Connecting-IP") ?? "";
  if (!attempts.allow(client, now)) return { kind: "refuse", reason: "tooFast" };
  return { kind: "room", roomId };
}
