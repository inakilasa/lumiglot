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

**Proof run here (not kept in the repo; T4a re-confirms it with committed shared vectors):** a frame sealed by `packages/link` (WebCrypto HKDF + AES-GCM,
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
- The add-on speaks **link protocol v1** (ADR-0009 §5): HKDF-SHA-256 room id (empty salt) and
  per-session keys (salt = 16-byte session id, info `lumiglot-link/1 send ` + device id), AES-256-GCM,
  same AAD, nonces, replay window, `hello`/echo liveness and floors, all through Kodi's own
  pycryptodome (`Crypto.Protocol.KDF.HKDF`, `AES.MODE_GCM`). **No home-made crypto, none shipped by
  us.** No pycryptodome → the add-on says so and connects nothing. Only additions: the optional
  `film` message (§2) and the one-time QR pairing (§3); old peers reject unknown types as `unknown-type`
  (`codec.ts` → `Peer` `onRejected`, nothing shown), so they are harmless.
- **Python rules that keep GCM safe** (a port's usual traps):
  - a new random session id (`secrets.token_bytes(16)`) on **every** connection and service start;
    session id and `n` are never stored and a session never resumes;
  - one sender: `n` is taken and the frame sealed under **one lock** (Player callbacks, timers and the
    socket thread run at once; `n += 1` is not atomic). `n` ≤ 2⁵³−1 as in `Frame`;
  - `AES.new(key, MODE_GCM, nonce=<12 bytes>, mac_len=16)` (pycryptodome's default nonce is random and
    16 bytes), `update(aad)` first, a new cipher object per frame; tag = last 16 bytes of `c`; open only
    with `decrypt_and_verify` catching `ValueError`, then strict UTF-8;
  - every id, challenge and secret from `secrets`, never `random`; `time.monotonic()` for TTLs and
    clock offsets (a LibreELEC wall clock can jump when NTP syncs after boot).
- **Outbound only**: TLS WebSocket to a hard-coded relay host, `ssl.create_default_context()` with host
  check; **never `CERT_NONE`** (easy to reach through a client's `sslopt`). If a box has no CA store, the
  fix is a pinned vendored CA bundle (licence to check), never turning checks off. Nothing listens on
  Kodi; the add-on never reads or changes `services.*` settings (webserver, remote control, ZeroConf).
- **When it connects** (free relay quota; LibreELEC boxes run 24/7): only while a video plays, while
  "Link a phone" is open, and 5 minutes after stop; full-jitter backoff 1–30 s (ADR-0009 §7); after
  HTTP 403/404 on the upgrade (origin not allowed, rooms off) it stops until the next playback, so the
  kill switch does not cause endless retries.
- **WebSocket client**: T4a vendors a pinned pure-Python client if one with an allowed licence still
  supports Python 3.8 (candidate `websocket-client`, Apache-2.0 — **not verified**); otherwise a small
  RFC 6455 client on stdlib `socket`/`ssl` (framing only; TLS stays stdlib).
- **Relay origin**: the relay checks `Origin` on the upgrade. A non-browser client can send any value,
  so this is quota policy, not security, and no browser page can send it. The add-on sends its own fixed
  value `kodi-addon://service.lumiglot` (never the app's origin), in a new `LINK_NATIVE_ORIGINS` list
  next to `LINK_EXTENSION_ORIGINS`. Removing it switches off *our* add-on, not an abuser who changes
  origin. Rate limits do not depend on the origin. **Needs a relay deploy (maintainer).**
- Rejected (b) Kodi JSON-RPC from the phone: an https PWA may not open `http:`/`ws:` to the LAN (mixed
  content, ADR-0017 §1; Chrome's Local Network Access is Chrome-only); Kodi's TLS webserver needs a
  certificate the phone trusts; and "allow control from other systems" opens an unauthenticated control
  port to the whole LAN. (c1) a local server in the add-on: same wall plus a listening port. (c2) Kodi as
  a Jellyfin client already works through M8b-T2 with no new code (whether those clients obey remote
  commands: **not verified**, T5). (c3) relay HTTP polling: a new relay API for no gain.

### 2. Kodi as the film's source (time, commands, film identity)
- Kodi does everything a source does in ADR-0009 §3–4, ported from `packages/link`: answers `ping` with
  `pong` (t1/t2 on its monotonic clock, ms; without it the phone says `clock-unknown` and offers no
  commands); `claim {term}` and the election rules (higher term wins, tie → smaller device id); re-sends
  claim + last anchor when a peer becomes live; `release` on stop.
- **Anchors** as `anchor-publisher.ts`: `term`, rising `rev`, `positionMs` from `getTime()`, `rate`,
  `playing`, `at` on the pong clock, `jump` (seek, play/pause, speed), `caps`, `track: null` (Kodi has
  no subtitles), `held`. Sent on Player callbacks, on drift > 200 ms (checked every 1 s against
  `getTime()`), and a keep-alive every 30 s — the same policy as `limits.ts`, no 5 s stream.
- **Commands**: a port of `CommandGate` (dedupe by id with the first verdict, `stale-term`,
  `not-supported`, `bad-request` for a seek without a finite position, `out-of-order`, `expired` by
  `sourceNow − issuedAt`). **`ack` = the gate's verdict; confirmation = the next anchor.** Then only
  fixed calls: pause/play read `Player.Paused` with a constant condition string first (`pause()` toggles),
  `seekTime` clamped to `0..getTotalTime()`. Network data never reaches `executebuiltin`,
  `executeJSONRPC` (in-process JSON-RPC has every permission) or `getCondVisibility`.
- **Film identity**: optional v1 message `film` {tmdb? (int ≤ 10⁹), imdb? (`tt\d{1,10}`), title ≤ 200,
  year?, show?, season?, episode?}, only for library items; a plain file sends nothing (never a path).
  The PWA starts a subtitle search at most once per film change and never while one runs (a room member
  must not burn the user's provider quota).
- **The phone keeps the subtitles** (PWA change in T4b): today a phone with a film open claims the source
  (`useLinkSource` → `claimSource`). With a Kodi source it enters a new mode: follow Kodi's anchors while
  holding its own subtitles and hints, never claim, and offer its cues for the TV box (§4).

### 3. Pairing with a TV remote: a one-time QR, digits compared on both screens
- The QR never holds the room secret (a TV is seen by guests, phones and screen captures). Kodi makes a
  **one-time QR secret** Q (32 bytes, `secrets`, memory only, never on disk), shown as a link
  `#kodi=1&k=…&c=…` (production PWA URL fixed in the add-on; same check as `pair-link.ts`) only after the
  user picks "Link a phone". The phone opens it **in the installed PWA's scanner** (the iPhone camera
  opens Safari, whose storage is not the app's: ROADMAP M7c note). Rendezvous room = HKDF(Q, info
  `lumiglot-pair/1 qr rendezvous`), the same room shape as M7c-T4b (relay unchanged).
- Anyone who saw the QR knows Q, so Q alone must not let them pose as Kodi or as the phone. The flow is
  **M7c-T4b's sequence with random nonces instead of X25519 keys**:
  1. Kodi: random 16-byte nonce nK; `commit` c = SHA-256(fields("lumiglot-pair/1 qr commit", room,
     kodi id, nK)), repeated every 2 s for the whole pairing.
  2. Phone (only after seeing a commitment): `key` with its nonce nP and a flag **has-room yes/no**.
  3. Kodi takes the first `key`, sends `reveal` nK; the phone checks it against c.
  4. Both derive HKDF(ikm = Q, salt = SHA-256(fields("lumiglot-pair/1 qr transcript", room, "kodi", id,
     "phone", id, c, nK, nP, has-room)), 2-byte length before each field) with infos
     `lumiglot-pair/1 qr digits|qr mac|qr box phone>kodi|qr box kodi>phone`: 6 digits, an HMAC key and
     **one box key per direction**.
  5. **Both screens show the 6 digits; both users say yes** (remote on the TV, tap on the phone), then
     `confirm` → `secret` → `done` exactly as M7c-T4b. The direction is fixed by the MAC'd has-room
     flag: a linked phone seals **its** room secret for Kodi (box phone>kodi), so Kodi joins the phone's
     room and nothing else re-links; an unlinked phone gets a new secret from Kodi (box kodi>phone). One
     plaintext per key; zero IV as M7c-T4b.
- The commitment stops an observer of the QR who also controls the relay from choosing its nonce to make
  the digits match: 1 in 10⁶ per attempt, and a mismatch is visible. The phone's label shown on the TV is
  chosen by the sender, so it proves nothing; the digits are what the users compare.
- **Binding**: `confirm`, `secret` and `done` carry an HMAC over (type, sender id, recipient id,
  transcript); `commit`/`key`/`reveal` are bound by the transcript. Kodi takes the first `key` and keeps
  watching until `done`: a second commitment, key or reveal from another id ends the pairing on both
  sides ("another device used this code"). Garbage that does not parse is ignored; `abort` is not
  authenticated, so someone who saw the QR can stop a pairing (accepted, as in M7c-T4b).
- **A hostile relay alone** never sees Q, only the room id, sizes and timing: dropping gives a timeout,
  replays fail (bound to this pairing's ids and nonces, Q is one-time) — nothing beyond denial of
  service. Remaining accepted risk: a user taps yes on digits that do not match (as M7c-T4b).
- **One use**: on success, cancel, mismatch or 2 minutes, Q is dropped from memory and the QR hidden.
- Kodi lists linked devices ("New device: «label»" note when a never-seen device id becomes live) and has
  "Unlink" (deletes Kodi's copy; to remove Kodi from a shared room, the phone's existing unlink — new
  secret, re-pair the others — is the only real revocation).
- **Short code** (ADR-0009 M7c-T4b, Kodi as *enterer* with the remote's digits): only where pycryptodome
  ≥ 3.21 has X25519, feature-detected — a later task after T4c. Never a home-made X25519.
- **QR drawing**: from solid-colour `ControlImage` blocks (one per dark run), so the one-time secret never
  touches disk or Kodi's texture cache; vendored pure-Python QR encoder (candidate `segno`, BSD-3 — **not
  verified**).
- **Keys at rest**: one JSON file in `special://profile/addon_data/service.lumiglot/`
  (`xbmcvfs.translatePath`), created with `os.open(O_CREAT|O_EXCL|O_WRONLY, 0o600)` then `os.replace`,
  never in `settings.xml`. Honest limits: on Android Kodi's userdata may be on shared storage
  (`Android/data/…`, readable by apps with storage permission on Android ≤ 10, where 0600 does nothing —
  **not verified**), and backup add-ons copy `addon_data`. Same trust level as a browser profile:
  whoever controls the Kodi device has the room — and since Kodi may now hold the phone's existing room secret, that is the whole room (PC tab, iPad). The ADR-0009 rule stands: link only your own devices.

### 4. Subtitles on the TV (role `screen`, after the source role)
- **Own box**: `ControlLabel`s added to the fullscreen video window (`xbmcgui.Window(12005)`; labels are
  not focusable, so the remote should stay with the player) — **not verified**: OSD, skins, font names,
  focus. Never a `WindowDialog` (modal: steals the remote). Cues come from the phone over the link
  (ADR-0009 §8, memory only): the phone tells Kodi its track ref, Kodi puts it in its anchors, screens ask
  the phone with `cues?` as today. Exact message: T4c.
- **Highlights** need the phone to send marked spans (later). **Glosses stay on the phone** (no tapping
  with a remote).
- **One sanitizer for every network string Kodi shows** (cue text and `n`, device labels, film titles,
  notes): remove `[`, `]` and `$` (Kodi labels parse `[B]`, `[COLOR]`, `[CR]` and `$INFO[…]`,
  `$LOCALIZE[…]`, `$ADDON[…]`, `$VAR[…]`, `$ESCINFO[…]` — whether `setLabel` goes through that parser:
  **not verified**, so assume it does), control characters, bidi overrides (U+202A–202E, U+2066–2069),
  long runs of combining marks; cap in code points.
- `Player.setSubtitles(file)` writes subtitles to the TV's disk = an export → ADR-0016 rules (own uploads
  only until the maintainer decides). Fallback only. The M8b-T1 `.srt` export stays as is.

### 5. Packaging, tests, CI
- Code in `apps/kodi/` (Python, outside the pnpm workspace; ARCHITECTURE.md updated in T4a), add-on id
  `service.lumiglot`, `xbmc.service` extension (schema **not verified** on the wiki; copied from a current
  official add-on in T4a). Pure modules in `resources/lib/lumiglot/` (no `xbmc*` imports), a thin Kodi
  layer, tests with fakes in `apps/kodi/tests/`. Zip built by a script; "Unknown sources": **not verified**.
- **Shared test vectors**: TS tests write `packages/link/test-vectors/*.json`; pytest reads them. Single
  frames (good, tampered AAD, bad tag, oversized, bad base64) **and stateful scripts**: replayed old
  session, replay across our own reconnect, stale proof, challenge rotation, expired and out-of-order
  `cmd`, QR pairing transcripts and digits (both directions, a second device, a bad reveal).
- **Validators** mirror the zod schemas with Python's traps handled: bools are not numbers
  (`isinstance(True, int)`), `json.loads(parse_constant=…)` refuses NaN/Infinity, base64url checked by
  regex and exact length (22/43) before decoding and re-encoded to compare, session id exactly 16 bytes
  before HKDF, frame size capped before `json.loads`, unknown keys refused.
- CI: one job, matrix Python 3.8 + pycryptodome 3.9.4 and 3.11 + 3.12.0 (the Kodi 21 pairs), `pytest`
  only, pinned. Estimate 30–60 s per leg, not measured. No Kodi in CI.
- Licence: MIT like the repo **unless the maintainer decides otherwise** (Blockers). Vendored modules
  must be MIT/Apache/BSD/ISC; pycryptodome is Kodi's, not shipped by us.

### 6. Privacy
- No telemetry. **Never log**, at any level, the room or one-time secret, the pair link, cue text, titles
  or decrypted frames; exceptions never carry frame contents (Kodi's log uploader publishes logs).
- The add-on never reads or downloads the stream or its URL and never touches DRM (inputstream,
  `xbmcdrm`); it only asks the player for time, state and the info tag.

## Consequences (good / bad)
- Good: no new crypto, the relay protocol only gains optional messages, no listening port; the phone
  keeps subtitles and hints; a captured QR is worthless after first use or 2 minutes; during the window, digits
  compared on both devices stop impersonation.
- Good: subtitles stay in memory on the TV; the export rules of ADR-0016 are not bypassed.
- Bad: a second implementation of the link protocol in Python, kept honest only by shared vectors.
- Bad: one-time QR pairing is new PWA code (scanner flow + "follow Kodi" mode) in T4b.
- Bad: needs a relay deploy for the new origin; depends on Kodi shipping pycryptodome (unverified on
  several platforms); key file protection is weak on some Android boxes.

## Alternatives considered
See §1 (JSON-RPC, local server, Jellyfin client, polling) and §4 (`WindowDialog`, `setSubtitles`).
Also rejected: the room secret itself in the TV's QR (long-lived, seen by anyone in the room); anchors
every 5 s (needless frames); shipping our own crypto wheels (native binaries per platform; a new crypto
dependency); a pure-Python AES/X25519 (home-made crypto).

## What only real devices can confirm (M8b-T5)
1. On each Kodi (Android TV, LibreELEC, Windows, desktop Linux): the add-on's "Check" screen shows
   Python and pycryptodome versions, and whether X25519 is there.
2. The relay connection over TLS works (certificate store on Android TV/LibreELEC).
3. "Link a phone" on the TV, scan the QR with the PWA's scanner on the iPhone, say yes on the TV: link done, then pause/play/seek from the phone; note how fast the
   TV reacts and whether the phone's subtitles stay in time (measure the offset after a seek).
4. `getTime()` precision: pause on a subtitle change, compare with the phone.
5. Subtitle box over the film in Estuary and one other skin: readable, remote still controls the film,
   OSD open/close, box gone after stop.
6. Optional: Kodi as a Jellyfin client (JellyCon / Jellyfin for Kodi) with M8b-T2's phone path.
7. Android TV: where Kodi's `addon_data` lives (app-private or shared storage) and whether the key
   file's mode holds; the QR leaves nothing in `userdata/Thumbnails`.
8. Labels: does a cue reading `$INFO[System.BuildVersion]` show the version if not sanitized? (Test
   build only; decides whether `$` stripping is required or just careful.)
