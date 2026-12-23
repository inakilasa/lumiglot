/**
 * Transport port. The relay room (T3, a Durable Object WebSocket) is the first adapter; a
 * direct WebRTC data channel on the same Wi-Fi can be another later. Transports carry opaque
 * frame strings to every other device in the room, best effort: they may drop, duplicate,
 * delay or reorder frames, and the protocol copes with all of that.
 */
export interface TransportHandlers {
  open(): void;
  frame(text: string): void;
  /** Called once per connection, also when `connect` fails. */
  close(): void;
}

export interface TransportConnection {
  send(text: string): void;
  close(): void;
}

export interface TransportPort {
  /** Open a connection to the room. Only the room id (never the secret) goes to the network. */
  connect(roomId: string, handlers: TransportHandlers): TransportConnection;
}
