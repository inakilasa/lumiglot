# @lumiglot/link-relay

Browser adapter that carries [`@lumiglot/link`](../link/README.md) frames through a room on the
project relay ([apps/relay](../../apps/relay/README.md), ADR-0009 §6, M7c-T3).

- `createRelayTransport({ relayUrl, onClosed })` → a `TransportPort` for `LinkPeer`. One
  WebSocket per connection to `wss://<relay>/link/v1/rooms/<room id>`; only the room id (never
  the secret) goes to the network. `relayUrl` defaults to `DEFAULT_RELAY_URL` from
  `@lumiglot/providers` (the same relay as subtitles); https on the default port only (plain
  `http://localhost` for development); a relay URL with a path, query or credentials is refused.
- No reconnection here: `LinkPeer` reconnects with backoff. A keep-alive `ping` every 40 s is
  answered by the relay runtime without waking the room; no answer for 100 s → the connection
  is treated as dead and closed.
- Incoming: text only, ≤ 64 KiB, `pong` filtered; `LinkPeer` validates every frame with zod.
  Outgoing: dropped (not queued) while closed, oversized or while more than 6 MiB (one whole subtitle track) waits on the uplink.
- `onClosed(reason)`: `full`, `tooFast`, `tooBig`, `idle`, `badRequest` (from the room),
  `normal`, `network`, `badRoomId` or `badRelayUrl`, for diagnostics and the pairing UI (T4/T5).
- `@lumiglot/link-relay/protocol`: the wire contract shared with the Worker (path, room id
  format, limits, keep-alive strings, close codes). No imports, so the Worker bundles it as is.

Not started by anything in the app yet (T5 wires it).
