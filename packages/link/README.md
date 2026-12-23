# @lumiglot/link

Linked devices ([ADR-0009](../../docs/adr/0009-linked-devices-protocol.md)): a source that owns
film time, screens that show subtitles, remotes that look up, save and send commands. Pure
TypeScript: no DOM, no network (transports are injected), WebCrypto only, zod at every boundary.

## Public API (`src/index.ts`)
- Keys: `newRoomSecret`, `parseRoomSecret`, `deriveRoomKeys` → `roomId` (public) + session keys.
- `LinkPeer` (`pair`, `unlink`, `suspend`, `resume`, `tick`, `state`, `settled`): connection,
  encryption, liveness challenge, reconnection. `LinkDevice` on top: `claimSource`,
  `releaseSource`, `observe(state, caps, track)`, `filmTime()`, `command(kind, pos)`,
  `provideCues`, events `onCommand`, `onAck`, `onCues`, `onSourceChange`.
- Pure parts, usable alone: `linkStep` (state machine), `ClockOffset`, `FollowerClock`,
  `publishReason`, `SourceElection`, `CommandGate`/`commandBlock`, `chunkCues`/`CueAssembler`,
  `decodeMessage`/`encodeMessage`, `parseFrame`, `reconnectDelay`, `LIMITS`.
- `TransportPort`: implement it for the relay room (M7c-T3) or WebRTC.
- `@lumiglot/link/testing` (tests only): `SimNetwork` (latency, jitter, loss, duplicates,
  reordering, outages, a relay that holds or replays frames), `SimClock` (wrong, drifting,
  paused clocks), `threeDevices` scenario.
