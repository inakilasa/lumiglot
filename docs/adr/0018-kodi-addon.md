# ADR-0018: Kodi add-on — a linked device through the relay (spike M8b-T3)
- Status: proposed
- Date: 2026-12-25

## Context
M8b-T3: decide how a Kodi add-on should give the phone the film's exact time, take play/pause/seek
from it, and maybe show our own subtitle box on the TV, so M8b-T4 is built without guessing. The
phone must keep working alone; nothing on the user's Kodi may be exposed to the internet.

**Sources read on 2026-12-25** (kodi.wiki and xbmc.github.io/docs.kodi.tv answer 403 to automated
reading, so the Kodi **source** was read instead, branch `Omega` = Kodi 21 unless noted):
`xbmc/interfaces/legacy/{Player.h, Player.cpp, InfoTagVideo.h, Window.h, WindowDialog.h, Monitor.h}`,
`xbmc/application/ApplicationPlayer.cpp`, `xbmc/network/TCPServer.cpp`, `system/settings/settings.xml`
(services part only as a summary, not verbatim), `tools/depends/target/python3/PYTHON3-VERSION`
(Omega, Nexus, master), `tools/depends/target/pythonmodule-pycryptodome/{Makefile, ...-VERSION}`
(Omega, master), `project/BuildDependencies/scripts/0_package.target-win10-x64.list` (Omega),
`addons/webinterface.default/lang/en/app-readme.html`, `github.com/xbmc/repo-scripts` (omega and
nexus listings, CONTRIBUTING.md), and pycryptodome.org (changelog, licence, `protocol/dh`, `public_key/ecc`).
"**Not verified**" marks everything that could not be read; those items are steps in M8b-T5.

## Facts found
**Kodi and Python.** Python in Kodi's own build tree: Nexus (20) 3.11.2, Omega (21) 3.11.7, master
3.15.3. Windows x64 Omega packages **Python 3.8.15**. Desktop Linux Kodi uses the distribution's
Python (not verified which). Whether Kodi 22 is released: not verified. `xbmc.python` API numbers per
version: not verified (wiki).

**Reading playback** (`xbmc.Player`, verbatim docstrings): `getTime()` → "current time ... as fractional
seconds" (`double`); `getTotalTime()` "only accurate to the full second"; `seekTime(seconds: float)`;
`pause()` "Pause or resume playing if already paused" (a **toggle**); callbacks `onAVStarted` (v18+),
`onPlayBackPaused`, `onPlayBackResumed`, `onPlayBackSeek(time, offset)`, `onPlayBackSpeedChanged(speed)`,
`onPlayBackStopped`, `onPlayBackEnded`. Paused = playing with speed 0 (`ApplicationPlayer.cpp`).
`getVideoInfoTag()` throws when the file is not a video. `InfoTagVideo`: `getTitle`, `getIMDBNumber`,
`getTVShowTitle` (v17) verified verbatim; `getUniqueID(key)` (v20), `getYear`, `getSeason`,
`getEpisode` only from a summary (not verbatim). `Monitor.onNotification(sender, method, data)` (v13,
data is JSON). Real precision of `getTime()` on Android TV/LibreELEC: **not verified**.

**Crypto in Kodi.** Kodi's build tree compiles **pycryptodome** with its C extensions (Android gets a
`dlopen` patch): Omega **3.12.0**, master 4.8.0; Windows x64 Omega packages **3.9.4**. Not in the
official add-on repo as `script.module.pycryptodome` (omega/nexus listings: absent). pycryptodome
licence: "BSD-2-Clause AND Unlicense"; X25519 arrived in **3.21.0** (2024-09-30). Whether the module is
importable by add-ons on Android TV, LibreELEC, desktop Linux: **not verified**.

**Proof run here (not kept in the repo):** a frame sealed by `packages/link` (WebCrypto HKDF + AES-GCM,
real `frameAad`) was opened in Python with pycryptodome **3.12.0 and 3.9.4**: same room id, plaintext
read, a changed AAD refused. Both versions refuse `ECC.generate(curve="curve25519")`. So the link
protocol (§5 of ADR-0009) is reachable on Kodi 21 with Kodi's own module; the **short-code pairing
(X25519) is not**.

**WebSocket client.** None in the official repo listings (omega/nexus). Python's stdlib has none.

**JSON-RPC.** The TCP JSON-RPC server grants every operation (`GetPermissionFlags` → `OPERATION_PERMISSION_ALL`,
no authentication in `TCPServer.cpp`); its port default (9090) and how "other systems" changes the bind
address are **not verified**. `services.webserverssl` exists (summary only).

**Windows over video.** `xbmcgui.WindowDialog` is modal (`IsModalDialog()` returns true) — so it takes
the remote. `xbmcgui.Window(existingId)` wraps an existing window and `addControl` adds to it; nothing
in the headers says whether controls added to the fullscreen video window keep remote focus away, survive
the OSD, or how skins affect them: **not verified**.

**Licence.** Kodi's rules for the official repository live on the wiki (unreadable); repo-scripts'
CONTRIBUTING.md says nothing about licences. Whether a Python add-on must be GPL: **not verified, not
decided** (PROGRESS Blockers).

## Decision

### 1. Channel: the add-on is one more linked device on the existing relay (option a)
- The add-on speaks **link protocol v1 unchanged** (ADR-0009 §5): HKDF-SHA-256 room id and per-session
  keys, AES-256-GCM, same AAD, nonces, replay window and `hello`/echo liveness, all through Kodi's own
  pycryptodome (`Crypto.Protocol.KDF.HKDF`, `AES.MODE_GCM`), randomness from `secrets`. **No home-made
  crypto, no crypto we ship.** No pycryptodome → the add-on says so and connects nothing.
- Outbound only: a TLS WebSocket to the relay (stdlib `ssl`, certificate checked). Nothing listens on
  the Kodi device; the user changes no Kodi network setting. The phone and the PWA are unchanged except
  for §4; without Kodi nothing changes.
- **WebSocket client**: T4a vendors a pinned pure-Python client if one with an allowed licence still
  supports Python 3.8 (candidate: `websocket-client`, Apache-2.0 — version support **not verified**);
  otherwise a small RFC 6455 client on stdlib `socket`/`ssl` (framing only; TLS stays stdlib).
- **Relay origin**: the relay checks `Origin` on the upgrade. A non-browser client can send any value,
  so this is quota policy, not security. The add-on sends its own fixed value
  `kodi-addon://service.lumiglot` (never the app's origin), added to `LINK_EXTENSION_ORIGINS`, so the
  maintainer can switch Kodi off on its own. **Needs a relay deploy (maintainer).**
- Rejected (b) Kodi JSON-RPC from the phone: an https PWA may not open `http:`/`ws:` to the LAN (mixed
  content, ADR-0017 §1; Chrome's Local Network Access is Chrome-only); Kodi's TLS webserver needs a
  certificate the phone trusts; and "allow control from other systems" opens an unauthenticated control
  port to the whole LAN. Rejected (c1) a local HTTP server in the add-on: same mixed-content wall plus a
  listening port. (c2) Kodi as a Jellyfin client already works through M8b-T2 with no new code
  (whether those Kodi clients obey remote commands: **not verified**, T5). (c3) relay HTTP polling: a
  new relay API for no gain.

### 2. Reading time and taking commands (role `source`)
- Anchors from `getTime()` + `time.monotonic()`, sent on `onAVStarted`, pause/resume, seek, speed
  change, and every 5 s while playing; the phone's existing clock logic (ADR-0009 §3) does the rest.
- Commands (`cmd` play/pause/seek, ADR-0009 §4): pause/play check `xbmc.getCondVisibility("Player.Paused")`
  first because `pause()` toggles; seek clamps to `0..getTotalTime()`. The `ack` is sent after the call;
  **confirmation is the next anchor** (as with Jellyfin): the phone shows the state Kodi reports, not
  the command it sent. Capabilities `{play, pause, seek}` all true while a video plays.
- **Film identity** (new): an optional message `film` {tmdb?, imdb?, title, year?, show?, season?,
  episode?} from the info tag, only for library items; a plain file sends nothing (the phone's search
  box stays empty, never the file path). Old PWAs drop the unknown type as undecodable (to check in
  T4a with `decodeMessage`). The PWA starts the subtitle search like the Jellyfin path.

### 3. Pairing with a TV remote
- **Kodi 21 (no X25519): QR only.** The add-on makes the room secret (`secrets.token_bytes(32)`) and
  shows the **same pair link** as the PWA (`#link=1&k=…&c=…`, `buildPairLink` rules) as a QR on the TV,
  only when the user opens "Link a phone", hidden after 2 minutes or once a device says `hello`. The
  phone's camera opens it; a phone already linked gets the PWA's existing "replace" choice (the TV's room
  wins; an iPad must scan the TV too). QR generation: vendored pure-Python generator (candidate `segno`,
  BSD-3 — **not verified**), rendered to a PNG in the add-on's data folder, shown with `ControlImage`.
- **Short code** (ADR-0009 M7c-T4b, the add-on as *enterer*, digits typed with the remote): only where
  pycryptodome ≥ 3.21 has X25519, feature-detected (later task, T4c). Never a home-made X25519.
- Keys: one JSON file in `special://profile/addon_data/service.lumiglot/` (`xbmcvfs.translatePath`),
  mode 0600 where the OS has it, never in `settings.xml`, never logged. "Unlink" deletes it and makes a
  new secret next time. Same trust level as a browser's storage: whoever controls the Kodi device can
  read it (no OS keystore is offered to add-ons — not verified otherwise).

### 4. Subtitles on the TV (role `screen`, later than the source role)
- **Own box**: `ControlLabel`s added to the fullscreen video window (`xbmcgui.Window(12005)`, labels are
  not focusable, so the remote should stay with the player) — **not verified**: OSD, skins, font names,
  focus. Never a `WindowDialog` (modal: steals the remote). Cues arrive over the link (ADR-0009 §8,
  memory only, never written to disk), shown with the optional translation line (`n`).
- **Highlights**: the add-on cannot run `packages/nlp`; level-aware highlighting needs the phone to send
  marked spans (protocol addition, later). **Glosses stay on the phone** (no tapping with a remote).
- **Untrusted text**: Kodi labels interpret `[B]`, `[COLOR]`… tags (label formatting: not verified from
  docs); cue text is stripped of `[` `]` before display and length-capped.
- `Player.setSubtitles(file)`: Kodi renders it with the user's own settings, but it writes the subtitles
  to the TV's disk = an export, so it follows ADR-0016 (own uploads only until the maintainer decides).
  Kept as the fallback when the overlay fails on a skin. The M8b-T1 `.srt` export stays as is.

### 5. Packaging, tests, CI
- Code in `apps/kodi/` (add-on id `service.lumiglot`, `xbmc.service` extension — schema **not verified**
  on the wiki; copy from a current official add-on in T4a). Pure modules in `resources/lib/lumiglot/`
  (no `xbmc*` imports), a thin Kodi layer, tests with fakes in `apps/kodi/tests/`. Installed from a zip
  built by a script (`zip` of the folder); "Unknown sources" requirement: **not verified**.
- **Shared test vectors**: TS tests write `packages/link/test-vectors/*.json` (frames, AAD, room ids, a
  tampered frame, a replay); Python tests read them, so protocol drift fails CI on both sides.
- CI: one job, matrix Python 3.8 + 3.11 with pycryptodome 3.9.4 / 3.12.0 (the Kodi 21 pairs), `pytest`
  only, pinned. Estimate 30–60 s per leg, not measured. No Kodi in CI.
- Licence: the add-on is MIT like the repo **unless the maintainer decides otherwise** (Blockers).
  Vendored modules must be MIT/Apache/BSD/ISC; pycryptodome is Kodi's, not shipped by us.

### 6. Security
- Every frame is untrusted: size cap before `json.loads`, strict validators mirroring the zod schemas
  (unknown keys refused), numbers bounded, commands rate-limited and seek clamped; the vectors include
  bad frames. No `eval`, no shell, no file path from the network.
- No telemetry, no logs of secrets, cue text or titles at default log level. The add-on never reads or
  downloads the stream or its URL, never touches DRM (inputstream/`xbmcdrm`); it only asks the player
  for time, state and the info tag.

## Consequences (good / bad)
- Good: no new crypto, no relay protocol change, no listening port; the phone keeps its role; the
  same Python core can later serve other boxes.
- Good: subtitles stay in memory on the TV; the export rules of ADR-0016 are not bypassed.
- Bad: a second implementation of the link protocol in Python, kept honest only by shared vectors.
- Bad: QR-only pairing on Kodi 21 makes the TV's room win (other devices re-link).
- Bad: needs a relay deploy for the new origin; depends on Kodi shipping pycryptodome (unverified on
  several platforms).

## Alternatives considered
See §1 (JSON-RPC, local server, Jellyfin client, polling) and §4 (`WindowDialog`, `setSubtitles`).
Also rejected: shipping our own crypto wheels (native binaries per platform; a new crypto dependency),
and a pure-Python AES/X25519 (home-made crypto).

## What only real devices can confirm (M8b-T5)
1. On each Kodi (Android TV, LibreELEC, Windows, desktop Linux): the add-on's "Check" screen shows
   Python and pycryptodome versions, and whether X25519 is there.
2. The relay connection over TLS works (certificate store on Android TV/LibreELEC).
3. Scan the TV's QR with the iPhone: link done, then pause/play/seek from the phone; note how fast the
   TV reacts and whether the phone's subtitles stay in time (measure the offset after a seek).
4. `getTime()` precision: pause on a subtitle change, compare with the phone.
5. Subtitle box over the film in Estuary and one other skin: readable, remote still controls the film,
   OSD open/close, box gone after stop.
6. Optional: Kodi as a Jellyfin client (JellyCon / Jellyfin for Kodi) with M8b-T2's phone path.
