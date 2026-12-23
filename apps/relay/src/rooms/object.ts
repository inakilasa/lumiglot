// Durable Object for one linked-devices room, with the WebSocket hibernation API: while the
// room is quiet the object leaves memory and the sockets stay open (ADR-0009, M7c-T3).
// Stores nothing but the idle-check alarm; no console output anywhere.

import { DurableObject } from "cloudflare:workers";
import { CLOSE, KEEPALIVE_PING, KEEPALIVE_PONG } from "@lumiglot/link-relay/protocol";
import { RoomCore, type RoomHost } from "./room-core";

export class LinkRoom extends DurableObject<unknown> {
  readonly #core: RoomCore<WebSocket>;

  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env);
    // Keep-alive answered by the runtime itself: it does not wake the object (official docs).
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(KEEPALIVE_PING, KEEPALIVE_PONG));
    const storage = ctx.storage;
    const host: RoomHost<WebSocket> = {
      sockets: () => ctx.getWebSockets(),
      lastPing: (ws) => ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? null,
      ensureAlarm: async (at) => {
        if ((await storage.getAlarm()) === null) await storage.setAlarm(at);
      },
      setAlarm: (at) => storage.setAlarm(at),
      deleteAlarm: () => storage.deleteAlarm(),
      now: () => Date.now(),
      newId: () => crypto.randomUUID(),
    };
    this.#core = new RoomCore(host);
  }

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response(null, { status: 426 });
    }
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    const refused = this.#core.admit();
    if (refused !== null) {
      // Not hibernatable and closed at once, so the adapter reads why (full, too fast).
      server.accept();
      server.close(CLOSE[refused], refused);
    } else {
      this.ctx.acceptWebSocket(server);
      await this.#core.joined(server);
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  override webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): void {
    this.#core.message(ws, message);
  }

  override async webSocketClose(ws: WebSocket): Promise<void> {
    await this.#core.left(ws);
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    await this.#core.left(ws);
  }

  override async alarm(): Promise<void> {
    await this.#core.alarm();
  }
}
