import type { TransportConnection, TransportHandlers, TransportPort } from "../transport.js";

/** One connection as the fake relay sees it. */
export interface HubSocket {
  readonly index: number;
  /** The room the device asked for. */
  readonly asked: string;
  /** The room the relay put it in (a hostile relay may split one room in two). */
  readonly room: string;
}

export interface HubFrame {
  from: HubSocket;
  to: HubSocket;
  text: string;
}

/**
 * Rendezvous rooms for pairing tests: delivery is immediate and in order, but every frame
 * passes `relay`, which may drop, change, add or reflect frames like a hostile relay. Nothing
 * here is the real relay.
 */
export class PairingHub implements TransportPort {
  readonly sent: Array<{ from: HubSocket; text: string }> = [];
  /** Where a new connection goes (default: the room it asked for). */
  place: (asked: string, index: number) => string = (asked) => asked;
  /** Frames delivered for one (sender, receiver) pair; default: the frame unchanged. */
  relay: (frame: HubFrame) => string[] = ({ text }) => [text];
  /** Connections never open (a relay without rooms, or no network). */
  offline = false;
  readonly #sockets = new Map<HubSocket, TransportHandlers>();
  #count = 0;

  connect(roomId: string, handlers: TransportHandlers): TransportConnection {
    const index = this.#count++;
    const socket: HubSocket = { index, asked: roomId, room: this.place(roomId, index) };
    if (this.offline) {
      queueMicrotask(() => handlers.close());
      return { send: () => undefined, close: () => undefined };
    }
    this.#sockets.set(socket, handlers);
    queueMicrotask(() => this.#sockets.has(socket) && handlers.open());
    return {
      send: (text) => this.#send(socket, text),
      close: () => void this.#sockets.delete(socket),
    };
  }

  /** Delivers `text` to every socket of `room` as if `from` had sent it (relay injection). */
  inject(room: string, text: string, from?: HubSocket): void {
    for (const [socket, handlers] of this.#sockets) {
      if (socket.room === room && socket !== from) handlers.frame(text);
    }
  }

  /** Sends `text` back to `to` only (relay reflection or a targeted forgery). */
  deliverTo(to: HubSocket, text: string): void {
    this.#sockets.get(to)?.frame(text);
  }

  get open(): HubSocket[] {
    return [...this.#sockets.keys()];
  }

  #send(from: HubSocket, text: string): void {
    if (!this.#sockets.has(from)) return;
    this.sent.push({ from, text });
    for (const [to, handlers] of [...this.#sockets]) {
      if (to === from || to.room !== from.room) continue;
      for (const out of this.relay({ from, to, text })) handlers.frame(out);
    }
  }
}
