# @lumiglot/relay

Cloudflare Worker with two jobs, both keeping nothing:

1. **OpenSubtitles relay** ([ADR-0002](../../docs/adr/0002-subtitle-api-access.md)), stateless: lets the browser reach the OpenSubtitles API.
2. **Linked-devices rooms** ([ADR-0009](../../docs/adr/0009-linked-devices-protocol.md), M7c-T3): a WebSocket room per pairing that forwards encrypted frames between the user's own devices.

## Subtitles
- Forwards only `GET subtitles`, `POST download`, `POST login`, `GET infos/user` to `api.opensubtitles.com` (bodies validated), and `GET` of download links on OpenSubtitles https hosts (max 2 redirects, each re-checked).
- Holds **no keys**: the user's `Api-Key` / `Authorization` go to the API host only, never logged or stored.
- CORS only for the origins in `src/config.ts` (this is not authentication). No cookies, 4 KB request / 2 MB response caps, 15 s timeout, logs off.

## Rooms
`wss://<relay>/link/v1/rooms/<room id>` (wire contract: `packages/link-relay/src/room-protocol.ts`).
- The Worker checks the `Origin` (browsers skip CORS for WebSockets; same app origins as subtitles, extension origins in `LINK_EXTENSION_ORIGINS` from M8), `GET` + `Upgrade: websocket`, the room id (22 canonical base64url characters = the 16-byte HKDF id from `@lumiglot/link`) and a best-effort per-client attempt rate, then hands the upgrade to the `LinkRoom` Durable Object named by the room id.
- `LinkRoom` (SQLite-backed, WebSocket **hibernation** API): forwards each text frame to the *other* open sockets, never parses it, never echoes it. While nobody sends, the object leaves memory and the sockets stay open.
- Limits (`src/rooms/limits.ts`): 64 KiB per frame, 4 devices, 300-frame / 10 MiB bursts refilled at 10 frames/s and 256 KiB/s per socket, 20 joins a minute per room, 30 attempts a minute per client address per isolate, sockets idle for 10 min closed. Close codes: `4400` bad request, `4408` idle, `4409` full, `4413` too big, `4429` too fast.
- Keep-alive: clients send `ping` every 40 s; the runtime answers `pong` by itself (`setWebSocketAutoResponse`), so it neither wakes the object nor bills duration. Protocol-level pings are free too, but browsers cannot send them.
- Stores nothing but the idle-check alarm time; per socket only "last frame at" (minute resolution) in the hibernation attachment. No logs.
- Kill switch: `roomsEnabled: false` in `src/config.ts` answers 404 for room paths and leaves subtitles as they are.

### Free plan
Durable Objects run on the Workers Free plan with SQLite storage only. Free: 100,000 Durable Object requests and 13,000 GB-s a day (reset 00:00 UTC). Each connection is one request; incoming WebSocket messages count 20:1; outgoing messages and protocol pings are free; auto-response pings bill no duration, but the docs do not say whether they count as incoming messages, so assume they do. A 2-hour film with 3 devices: ~1,000 frames (50 requests) + 540 keep-alive pings (27) + a few connections ≈ 80 requests, so the quota covers roughly a thousand such evenings a day. When it runs out, "operations on Durable Objects may fail with an error" until 00:00 UTC: connections are refused, `LinkPeer` keeps retrying with backoff (up to 30 s) and every app simply goes on standalone (ADR-0009 §7); subtitles are unaffected unless the Worker's own 100,000 requests/day are also spent.

## Build, test, deploy
Build tooling: `vite` + `@cloudflare/vite-plugin` bundle the Worker; `cf` deploys it. `workerd` install scripts are disabled (`allowBuilds` in pnpm-workspace.yaml) because deploys don't need them; the platform package already ships the `workerd` binary, so `vite dev` / `cf dev` and the room tests run on the real runtime without them.

- `pnpm build` (from this folder) → `.cloudflare/output`.
- Tests (from the repo root, part of `pnpm verify`): `src/relay.test.ts` (subtitles), `src/rooms/*.test.ts` (room logic with fake sockets: forwarding, limits, idle, hibernation wake), `src/rooms/room.workerd.test.ts` (the real Worker + Durable Object in local workerd, and three `LinkDevice`s from `@lumiglot/link` linking through a room).
- Types: `tsc -p apps/relay/tsconfig.json` (Workers types); the root `tsconfig.json` covers the runtime-free files and tests.

## Project deployment
`https://lumiglot-relay.porton-7k2q.workers.dev` (maintainer's Cloudflare account) — the default `DEFAULT_RELAY_URL` in packages/providers, used for subtitles and rooms.

## Self-host
Fork the repo (the Worker bundles `packages/link-relay/src/room-protocol.ts`), edit `allowedOrigins` (and, for rooms, `LINK_EXTENSION_ORIGINS` if you build the extension) in `src/config.ts`, then from this folder: `pnpm deploy` (needs the `cf` CLI, logged in). The first deploy creates the `LinkRoom` Durable Object namespace (declared in `cloudflare.config.ts` → `exports`; no migrations list). Point Lumiglot's settings to your Worker URL, and add it to `connect-src` in `apps/pwa/csp.ts`.

Removing rooms later: set `roomsEnabled: false` (any time, reversible). Deleting the class needs `LinkRoom: exports.durableObject({ state: "deleted" })` in `cloudflare.config.ts`; that is a lifecycle change, and Cloudflare does not allow rolling back across one.
