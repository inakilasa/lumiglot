// Cloudflare Worker entry point for the Lumiglot relay: OpenSubtitles (ADR-0002) and
// linked-devices rooms (ADR-0009).
import { CLOSE, type RoomCloseReason } from "@lumiglot/link-relay/protocol";
import { defaultConfig } from "./config";
import { errorResponse } from "./http";
import { handleRelay } from "./relay";
import { ClientAttempts } from "./rooms/client-attempts";
import { LinkRoom } from "./rooms/object";
import { isRoomRequest, roomDecision } from "./rooms/route";

export { LinkRoom };

// null in every build (deploys included); a number only on the local dev server the e2e suite starts.
const attempts = new ClientAttempts(__E2E_CLIENT_ATTEMPTS__ ?? undefined);

/** Accepts the upgrade and closes it at once with a reason the adapter can read. */
function refuse(reason: RoomCloseReason): Response {
  const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
  server.accept();
  server.close(CLOSE[reason], reason);
  return new Response(null, { status: 101, webSocket: client });
}

function openRoom(request: Request, ctx: ExecutionContext): Promise<Response> | Response {
  const decision = roomDecision(request, defaultConfig, attempts, Date.now());
  if (decision.kind === "http") return errorResponse(decision.status, decision.message, null);
  if (decision.kind === "refuse") return refuse(decision.reason);
  return ctx.exports.LinkRoom.getByName(decision.roomId).fetch(request);
}

export default {
  fetch(request: Request, _env: unknown, ctx: ExecutionContext): Promise<Response> | Response {
    if (isRoomRequest(request)) return openRoom(request, ctx);
    return handleRelay(request, defaultConfig, (url, init) => fetch(url, init));
  },
} satisfies ExportedHandler;
