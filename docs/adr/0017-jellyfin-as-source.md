# ADR-0017: Jellyfin as the film's source (session time and playback commands)
- Status: accepted
- Date: 2026-12-25

## Context
M8b-T2: a learner watches a film on a TV with their own Jellyfin server. The PWA on the phone asks
that server which session is playing, follows its time without listening, and plays, pauses and
seeks it. It is optional: without Jellyfin nothing changes. The published PWA is https (GitHub
Pages) with a strict `<meta>` CSP whose `connect-src` is a short fixed list (`apps/pwa/csp.ts`), and
the server address is only known at run time.

Facts were read on 2026-12-25 from the current Jellyfin sources (branch `master`, files under
`github.com/jellyfin/jellyfin`: `Emby.Server.Implementations/Session/SessionManager.cs`,
`Jellyfin.Api/Controllers/{SessionController,QuickConnectController,UserController,TimeSyncController,SystemController}.cs`,
`Jellyfin.Server.Implementations/Security/AuthorizationContext.cs`,
`Jellyfin.Server/Configuration/CorsPolicyProvider.cs`, `MediaBrowser.Model/Dto/SessionInfoDto.cs`,
`MediaBrowser.Model/Session/{PlayerStateInfo,PlaystateCommand}.cs`,
`MediaBrowser.Model/Configuration/ServerConfiguration.cs`,
`Emby.Server.Implementations/QuickConnect/QuickConnectManager.cs`,
`Emby.Server.Implementations/HttpServer/WebSocketManager.cs`), `jellyfin-web`
(`src/components/playback/playbackmanager.js`), the official docs (`jellyfin.org/docs/general/server/quick-connect/`,
`.../post-install/networking/`, `.../networking/reverse-proxy/`), MDN (Mixed content, `<iframe sandbox>`),
the Chrome blog "Local Network Access" and the CSP Level 3 draft. Where a fact was not found it says so.
A real server was only asked unauthenticated public questions (public info, the time endpoint, a CORS
preflight) to check headers.

## Decision

### 1. Which servers work (reachability)
- An https page may not `fetch()` an `http://` address: MDN lists `fetch()` as blockable mixed content
  in every browser. Chrome's Local Network Access exemption (Chrome 142+, after a permission prompt) is
  Chrome-only and not in Safari, so it is not relied on. **No relay proxying, no downgrade, no trick.**
- **Works**: an `https://` address with a certificate the phone trusts: Jellyfin behind the user's
  reverse proxy (the docs recommend it: "it is strongly recommended to handle HTTPS termination
  separately on a reverse proxy"), or a private VPN name with a real certificate (for example a
  Tailscale `*.ts.net` name with HTTPS on). **Does not work**: `http://192.168.x.y:8096`, a
  self-signed certificate (the docs "strongly discourage" them; browsers refuse them in `fetch`).
  The settings screen says this **before** anything is typed and before any code is shown.
- Address rules: `https:` only, no user/password, no query or fragment, a host (IP literal or name),
  optional port and base path (Jellyfin's "Base URL"); normalised (lower-case host, no trailing `/`,
  ≤ 300 characters). The user types it and confirms it with the button; it is **never** read from a
  link, a QR, a fragment or a linked-device message. E2E builds alone also accept
  `http://localhost:<port>` (the mock server).
- CORS (`CorsPolicyProvider.cs`): any method and header; origin `*` when `CorsHosts` is the default
  `["*"]`, otherwise only the listed origins with credentials. No exposed headers, no preflight max
  age (checked on a real server: `Access-Control-Allow-Origin: *`, the preflight allows
  `authorization`, no `Access-Control-Max-Age`, so browsers repeat the preflight after their own
  short default). A server whose admin restricted `CorsHosts` refuses us (see §2: our requests say
  `Origin: null`); the UI says "the server refused the browser" and the guide names the setting.
  Proxies that add their own CORS rules must allow it too.

### 2. Content Security Policy: a sandboxed bridge frame
- The main app's `connect-src` **is unchanged**. Jellyfin traffic goes through
  `jellyfin/bridge.html`, a page of our own origin loaded in
  `<iframe sandbox="allow-scripts">` (**no** `allow-same-origin`): its origin is opaque, so it cannot
  read the app's IndexedDB, localStorage, cookies or Cache Storage, nor touch the app's DOM.
  Its own `<meta>` CSP: `default-src 'none'; script-src 'self'; connect-src https:` (+ the mock's
  `http://localhost:*` in e2e builds only); `base-uri 'none'; form-action 'none'`.
- It speaks a **narrow protocol** over a `MessageChannel`: only the Jellyfin calls below, each with a
  fixed method and path built inside the frame from validated parts (address, 32-hex ids, command
  enum, integer ticks). There is no generic fetch. Both sides validate every message with zod
  (`protocol.ts` is bundled into the frame). The frame answers with a status and the parsed JSON body
  (≤ 1 MiB, 8 s timeout, `redirect: "error"`, `credentials: "omit"`, `cache: "no-store"`,
  `referrerPolicy: "no-referrer"`); the app validates every body again with its own zod schema.
- Handshake: the app puts a fresh 128-bit nonce in the frame's URL fragment; the frame posts `ready`
  with it to its parent; the app accepts it only when `event.source` is that iframe's window,
  `event.origin` is `"null"` and the nonce matches (a page navigated into the frame by an ancestor
  cannot know it; the security review found that race when the app itself is framed, and the
  bridge is not opened at all when `top !== self`), then transfers one port (the only thing ever
  posted with target `*`; a port carries nothing). The frame accepts a port only from `window.parent`
  with the app's origin (computed from its own URL). Everything else goes through the port.
- Checked in Chromium, Firefox and WebKit (Playwright 1.66, 2026-12-25): in such a frame
  `script-src 'self'` loads our script (the CSP3 draft: 'self' matches the policy's *self-origin*, not
  the opaque origin), `localStorage` throws, the frame's `fetch` follows its own CSP while the parent's
  stays blocked, and `postMessage` arrives with origin `"null"`. Safari on a real iPhone: not tried
  (HUMAN, `docs/prueba-m8b-t2-jellyfin.md`).
- The frame is built from TypeScript by a small Vite plugin (nested library build, IIFE: a module
  script would be a CORS request from an opaque origin) and precached with the app.
- **Alternatives rejected**: `connect-src https:` for the app (any injected script could then send
  anything anywhere); rewriting the meta CSP at run time (a meta CSP can only be tightened); fetching
  from the service worker (it is not bound by the page's meta CSP: that is a bypass, not a design);
  a per-server rebuild (static hosting); a relay proxy (sees tokens, breaks "your own server").
  Residual: a bug in the frame lets it reach any https host, but it holds only what the app gives it
  per request (address and token of the user's own server) and has no storage or DOM of the app.

### 3. Signing in: Quick Connect only, current header
- **Quick Connect** (anonymous `GET /QuickConnect/Enabled`, `POST /QuickConnect/Initiate`, anonymous
  `GET /QuickConnect/Connect?secret=…`, `POST /Users/AuthenticateWithQuickConnect {Secret}` →
  `AccessToken`, `User.Id`, `ServerId`). On by default (`QuickConnectAvailable = true`); requests
  expire after 10 minutes; the code has 6 characters. The user approves the code in their Jellyfin
  ("Settings > Quick Connect" in the docs). If the server has it off: "Dashboard > General >
  Enable Quick Connect on this server" (the docs' wording; an admin must do it). Lumiglot never sees a
  password, so **no user/password form** (not needed).
- The Quick Connect *secret* (not the token) travels in the query string of `/QuickConnect/Connect`,
  as the server demands; it is single-purpose, 64 hex, expires, and stays in memory.
- Header: `Authorization: MediaBrowser Client="Lumiglot", Device="…", DeviceId="…", Version="…", Token="…"`.
  The legacy `X-Emby-*` headers and `api_key` are off by default (`EnableLegacyAuthorization` = false)
  and are not used; the token is never put in a query string.
- The token is kept **only on this device**, in the existing keys database (`lumiglot-keys`, never in
  backups); the non-secret connection (address, user id, server name, a random device id) in
  `localStorage` `lumiglot.jellyfin` (zod-checked on read). Never in logs, URLs, diagnostics, history
  or linked-device messages. **Desconectar** calls `POST /Sessions/Logout` (deletes that device and its
  token on the server) and then deletes it here even if the server is unreachable (the UI says so).
  "Delete all keys" forgets it locally only.

### 4. Which session
- `GET /Sessions?activeWithinSeconds=900`. The endpoint is `[Authorize]` without an admin policy; for a
  non-admin it returns sessions that contain the user **and sessions without a user**, so the app keeps
  only `UserId === own id` that have a `NowPlayingItem` of type Movie/Episode/Video (not audio). Shown:
  device name, app and title (text only). One → offered directly; several → the user picks. No admin
  calls, no other user's data (even an admin's token: the filter is the same).

### 5. Time
- **No WebSocket**: Jellyfin's socket rejects a connection without a token and a browser cannot set
  headers on a WebSocket, so the token would go in the URL. Polling instead.
- Sessions carry `PlayState.PositionTicks` (100 ns), `IsPaused`, `CanSeek` and `LastPlaybackCheckIn`
  (server UTC, set when a client reports, i.e. not for the server's own automated progress).
  **No playback rate** in the session (field absent): rate is taken as 1.
- `jellyfin-web` reports on `timeupdate`, `pause` and `unpause` as they happen; a fixed 10 s interval
  was seen only in a summary of the file (not verbatim). Other clients (Android TV) were not read:
  their cadence is unknown.
- **Server clock**: `GET /System/Time` (`ReceiveTime`/`RespondTime`, the current endpoint), falling
  back to the obsolete but anonymous `GET /GetUtcTime` (`RequestReceptionTime`/
  `ResponseTransmissionTime`). The CORS response does not expose `Date`. NTP-style: 3 samples at start,
  the one with the shortest round trip wins (error ≤ half of it), again every 10 minutes.
- **Estimate**: on a change of position, pause or item, a new anchor = reported position at
  `LastPlaybackCheckIn` converted to our clock (if the check-in did not change with it, the reply's
  arrival time is used: less precise). Film time = anchor + elapsed (paused: anchor). This feeds the
  **existing player clock** (`useClock.follow`), which the linked-devices source already publishes:
  no second clock. The player's clock is moved only when it is more than **300 ms** off, so it never
  shivers. The user's nudges, "sync to this line" and "jump" are kept as an offset on top.
- **Precision, honestly**: error ≈ how exact the TV's reported position is + its network delay to the
  server (LAN: tens of ms) + half the time request's round trip. Seeks, pauses and resumes are seen
  within one poll (≤ 2 s while playing and visible) when the client reports them at once (web does);
  a client that reports only every N seconds shows them up to N s late. ~300 ms is reachable with a
  prompt client; not guaranteed. Not measured on real TVs (HUMAN task).
- **Polling** (one small GET per poll + a CORS preflight when the browser's cache expired): every 2 s
  while playing and visible, 5 s paused, 15 s hidden; never closer than 3× the last response time;
  after a network error 4, 8, 16, 30, 60 s. When the chosen session stops or vanishes (2 polls in a
  row) the app says "nothing is playing" and **stops polling**; "Look again" starts it. Next episode
  (another item in the same session) keeps the time and offers its title to search subtitles.

### 6. Commands
- `POST /Sessions/{id}/Playing/{Pause|Unpause|Seek}` (`seekPositionTicks`). A user may command their
  own sessions without extra rights (`AssertCanControl`). The server answers 204 **without waiting for
  the client**, so 204 proves nothing. Offered only when the session says `SupportsMediaControl`; seek
  only with `PlayState.CanSeek`. A command **counts only when a later poll shows it** (paused /
  playing / position within 3 s of the target, ≤ 5 s); the first miss says "tu tele no ha confirmado la orden" (a slow client gets a
  second chance); a second miss says "tu tele no acepta esta orden" and that command is no longer
  offered for that session. When nothing can be commanded, the phone's play/pause button still pauses
  its own subtitles. When the session ends, the phone's clock pauses. Linked remotes (ADR-0009) get the same
  capabilities through the existing room; their commands go through the same path.
- Since 2027-01-01 the bridge has one more fixed call, `POST /Lumiglot/Screens/{id}/View` with the subtitle
  mode of the phone, once per film and choice (three tries). It exists only with our plugin (ADR-0021 §15).

### 7. Fit with the rest
- This phone becomes the link source (ADR-0009 unchanged): screens and remotes follow it as when it
  listens. The film's title and ids (`ProviderIds.Tmdb`/`Imdb`, series name, season, episode) fill the
  title step and start the automatic subtitle search; with no catalog key the search box is filled.
- Not done here (possible follow-up): fetching subtitle files or media from Jellyfin.
- Everything the server sends is untrusted: zod with caps (strings ≤ 200, ≤ 50 sessions), timeouts,
  rendered as text.

## Consequences (good / bad)
- Good: no password seen; main CSP unchanged; the time works without the microphone; works with any
  Jellyfin client that reports progress.
- Bad: needs https with a valid certificate (many home servers are http only); precision depends on
  the TV's client; a non-default `CorsHosts` blocks it; polling costs a little battery.

## Alternatives considered
See §2 for the CSP options. WebSocket: rejected (token in URL). User/password login: not needed
(Quick Connect on by default), so not built. The Jellyfin TypeScript SDK: not needed for a handful of
calls (no new dependency).
