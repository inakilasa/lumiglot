# ADR-0009: Linked devices — roles, protocol, shared clock, end-to-end encryption
- Status: accepted (simulation only; T6 tries it on the maintainer's iPad + iPhone)
- Date: 2026-12-23

## Context
M7c-T2. The maintainer wants (2026-12-22): the PC browser plays the film and the phone, far
away or while the PC is on HDMI, follows it in real time to look up and save words and to
pause/seek; a TV channel or any unlinked player where the iPad shows the subtitles and the
iPhone is the remote; and **linking is optional**: the phone works fully alone and, if the
link, the other device or the internet drops, it goes on from its own clock, words and saving
still work, and it rejoins by itself.

Already decided (not reopened here): transport = a room on the project relay (T3, Durable
Object) first, direct WebRTC on the same Wi-Fi maybe later; end-to-end encrypted (the relay
never sees titles, subtitles, words or commands); no accounts, no telemetry, audio never
leaves the device. This ADR fixes the protocol that T3 (rooms), T4 (pairing), T5 (screen and
remote UI) and M8-T5 (extension as source) build on. Code: `packages/link` (no DOM, no
network, no other internal package; enforced by dependency-cruiser).

Platform facts checked on 2026-12-23 (Context7, official docs):
- Durable Objects run on the Workers **Free** plan (SQLite-backed, since 2025-04-07). Free:
  100,000 requests/day and 13,000 GB-s/day. A WebSocket connection costs one request;
  **incoming** WebSocket messages are billed 20:1, outgoing ones and protocol pings are free.
  With the Hibernation API (`acceptWebSocket`) an idle object leaves memory and stops billing
  duration. Limits: 32 MiB per received message, 32,768 hibernatable sockets per object,
  `serializeAttachment` ≤ 16 KiB, 10 tags per socket.
- WebCrypto: HKDF, AES-GCM and `getRandomValues` everywhere we run; X25519 (`generateKey`,
  `deriveBits`) is in the spec and MDN, browser versions were **not** confirmed here (see T4).
- zod 4: `z.strictObject`, `z.discriminatedUnion`, `safeParse` (already used, 4.6.7).

## Decision

### 1. Roles
- **source** owns film time: a browser player (PC, M8-T5 extension tab) or a phone that
  listens to a TV (its sync engine's lock is the time). It declares **capabilities**
  (`play`, `pause`, `seek`); a TV channel declares none.
- **screen** shows subtitles; **remote** taps, looks up, saves words and sends commands.
- One device may hold several roles (the iPhone listens = source, and is the remote, while the
  iPad is the screen). Roles in `hello` are informative; only `claim` makes a source.
- **Two claims**: a claim carries `term = highest term seen + 1`; the higher term wins, equal
  terms go to the smaller device id (every device decides alike, no coordinator). A source
  that hears a better claim (or an anchor of a better term) steps down and follows.
- **Source leaves** (`release`, or silent for 75 s): followers mark it `lost` and go on from
  their own clock with the last anchor. **Nobody is promoted automatically**: only a device
  that really knows the film time (a player, or a phone that listens) may claim. A lost source
  no longer blocks a newcomer's lower term.

### 2. Messages
Plaintext JSON `{"v":1,"t":...}` inside an encrypted frame, validated with `z.strictObject`
(unknown keys refused), numbers bounded, strings capped. Types: `hello` (challenge, optional
`to`/`echo`, `live`, roles, label ≤ 40), `ping`/`pong`, `claim`/`release`, `anchor`, `cmd`,
`ack`, `cues?`/`cues`, `bye`. Limits: 40 KiB plaintext (UTF-8), 64 KiB frame, 4 devices per
room, 10,000 cues and 3 MiB per track.
Version is read **before** the schema: newer → `newer-version`, older → `older-version`, an
unknown type → `unknown-type`, anything else wrong → `invalid`. Decoding never throws; the
peer reports the reason (`onRejected`) and ignores the frame. A future v2 must add a version
negotiation in `hello` before it changes any v1 message.

### 3. Shared clock
- Each device uses its own clock (the app passes `Date.now`: it keeps running while a phone
  sleeps; a wrong wall clock does not matter, only the offset is used).
- **Offset**: NTP-style ping/pong through the relay; the sample with the smallest round trip
  wins, error bound = half its round trip + 100 ppm drift since. A burst of 4 pings when a peer
  becomes live (or after any reconnection, which also forgets old samples), then one every
  2 minutes to the source (to every live peer only while no source is known).
- **Anchors** (`positionMs`, `rate`, `playing`, `at` on the source clock, `term`, `rev`,
  capabilities, track ref) are sent **on change** (play/pause, rate, seek or a jump, drift of
  the observed position beyond 200 ms) plus one keep-alive every 30 s. No tick per second.
  An anchor that says something new (play/pause, seek, held, film) is sent once more on the next
  tick with the same `rev` (added 2026-12-23): a lost frame no longer waits for the keep-alive.
- **Receivers compute film time locally**: `position + rate × (local + offset − at)`. Small
  corrections glide (at most 5 % faster/slower, so subtitles never jump back and forth);
  seeks, play/pause, rate changes and errors over 1 s snap once. A reordered older anchor never
  undoes a newer one (`rev`).
- **Rejoin rule**: the source's time always wins; while linked-but-lost a follower extrapolates
  from the last anchor and its last offset. After rejoining it measures the offset again and
  applies the next anchor with the same glide/snap rule: at most one correction, never a
  back-and-forth, because there is only one authority.

### 4. Commands
`cmd` = random id, per-remote-session `seq`, `term`, kind, optional position, `issuedAt` (the
remote's estimate of the source clock) and `ttlMs` (4 s). The source applies a command only if
it is the source of that term, declared the capability, the `seq` is newer than the last from
that remote session and the command is not older than its TTL on the source clock.
Duplicates get "ok" again without a second effect (ids remembered, 256). Only the source acks.
A command not acked within 0.8 s is sent again (same id and seq) until half its TTL is gone.
Two commands reordered on the way: the older one is refused (`out-of-order`), the newer wins.
The remote does not send when it is not linked, knows no source, the capability is missing
or its offset to the source is uncertain beyond 1.5 s. **Commands are never queued**: after a
loss the user taps again. A stale "pause" therefore never fires after a reconnection: late
delivery expires, and frames of a previous session are not live (below).

### 5. Encryption and keys (WebCrypto only)
- **Pairing secret**: 32 random bytes (`getRandomValues`), base64url. It travels only between
  the user's devices: in a link it sits in the **URL fragment** (never sent to a server; the
  app removes it from the address bar after reading it, T4).
- **Room id** = HKDF-SHA-256(secret, info `lumiglot-link/1 room-id`), 16 bytes. The relay only
  sees this; it cannot recover the secret.
- **Per sender session keys**: each connection starts a session with a random 16-byte id.
  Key = HKDF-SHA-256(secret, salt = session id, info = `lumiglot-link/1 send ` + device id),
  AES-256-GCM. **Nonce** = 4 zero bytes ‖ 64-bit sequence number: unique because the key is new
  for every session and the sequence only increases. **AAD** binds version, room id, device id,
  session id and sequence number, so a header cannot be moved.
- **Replay protection**: a 512-wide sliding window per sender session (each number once).
  A recorded old session replayed later still decrypts, so every session must first prove it
  is **live**: it has to echo a random challenge this device made in its current session
  (`hello` with `echo`). Until then only its `hello` is processed, and afterwards only frames
  with a sequence number at or above that proving hello count (so after our own reconnection,
  when replay windows are new, older frames of a still-live peer session cannot be replayed).
  A device that restarts is a new session and proves itself again. Whenever a live session
  ends (replaced by a newer session of its device, `bye`, silence) this device changes its
  challenge, so the old session's recorded proof can never make it live again; sessions that
  are live stay live. Forged frames never reach
  the session table; replayed authentic frames of old sessions can fill it (16 entries), but a
  live session is never evicted. Hello answers are limited to one per second per device,
  proof requests to one per 5 s.
- Metadata the relay still sees: room id, frame sizes and timing, and the random device id,
  which stays the same across that device's reconnections (so the relay can link them).
- Not done on purpose: no per-device signatures (every paired device holds the room secret and
  could impersonate another; they are all the same user's devices), no forward secrecy (a
  leaked secret decrypts recorded traffic of that room).

### 6. Transport port
`TransportPort.connect(roomId, {open, frame, close}) → {send, close}`: opaque strings to every
other device in the room, best effort; drops, duplicates, delays and reordering are handled by
the protocol. The relay room (T3) is the first adapter; WebRTC can be another.

### 7. Failure behaviour (pure state machine `linkStep`)
`alone` (never paired: full app) → `connecting` → `linked` ↔ `standalone` (network, peers gone,
suspended) → `rejoining` → `linked`; `unlink` → `alone` from anywhere. In `alone` and
`standalone` everything local keeps working; only the time source changes. Reconnection:
exponential backoff with full jitter (1 s … 30 s), reset once linked; nothing reconnects while
the page is hidden, `resume` reconnects at once. On every new connection: new session, forget
the clock offset, discovery `hello` (repeated 3 s … 60 s while alone in the room), pings.

### 8. Subtitles for a screen
**Decision: sent encrypted in chunks** (`cues`, ≤ 24 KiB each, reassembled and validated) by a
device that already has them, when a screen asks (`cues?` with the track id from the anchor),
each device answered at most once per 10 s. A screen asks again for the **missing chunks
only** after 10 s (doubling up to 5 min while nobody answers), so a lost chunk, a provider
that loads the subtitles later or two screens asking at once all end with the whole track.
The screen keeps them **in memory only**, for that film.
Why not a reference only: in the main case (TV channel, iPhone listens) there is nothing to
reference; with OpenSubtitles the screen would need the user's key and a second download from
their small daily quota, and a manual upload exists on one device only.
Provider terms: ADR-0002 keeps subtitles "cached locally only for the user's own study; never
redistributed by the project". Passing the user's own copy to the user's own second screen,
end to end encrypted, with nothing stored on the relay, stays within that (the project never
sees or keeps them). Not a legal doubt that blocks this task; T4 must say in the pairing UI
that linking is for **your own devices**, and screens must not add received subtitles to the
library or exports. If a provider's terms ever forbid it, T5 can switch that provider to
"reference only" without a protocol change (the screen simply never asks).

### Measured (simulation, not real devices)
`packages/link/src/sim.test.ts`: discrete-event network on a virtual clock. PC (source, 12 ms
+ up to 30 ms jitter), iPad (screen, 25 + 30 ms) and iPhone (remote, 40 + 60 ms, 2 % loss,
1 % duplicates), 3–5 % stalls of up to 400 ms (reordering), 10–20 ms up/down asymmetry, clocks
off by minutes to hours and drifting −48…+80 ppm. Error = film time shown minus the source
player's real position, sampled every 100 ms for 10 minutes after the first 10 s:

| seed | iPad p50 / p95 / max (ms) | iPhone p50 / p95 / max (ms) | frames in 10 min |
|---|---|---|---|
| 1 | 8 / 19 / 21 | 7 / 15 / 16 | 77 |
| 2 | 5 / 25 / 27 | 16 / 38 / 40 | 78 |
| 3 | 10 / 23 / 25 | 27 / 39 / 41 | 81 |

Also simulated: remote pause/seek/play applied once each, acked; a "pause" held by the relay
and delivered 20 s late → `expired`, and again after a reconnection → not live (no effect); an
iPhone suspended 4 min with its clock stopped → linked again 0.8 s after waking, p95 under
60 ms afterwards; an iPad offline 60 s → keeps going on its own clock (max error < 60 ms),
never goes backwards, glides back; the relay replaying every frame and injecting 200 garbage
frames → nothing applied twice; 20 forced reconnections, then the relay replaying all of them
plus the live session, also after the source itself reconnected → nothing delivered; a hidden
page with a retry pending does not reconnect until it wakes; two screens, 6,000 cues, a
provider that appears 25 s late and 1–2 % loss → both complete; two simultaneous claims with
one claim lost → one source everywhere. **The error is dominated by path asymmetry, which no
offset estimate can see.** Not modelled: screen render/decoder latency, a real browser's
timer throttling, real Wi-Fi. T6 measures on devices.
Relay load: ~80 frames per 10 min for 3 devices (with a screen that keeps asking for a track
nobody provides) → a 2-hour film ≈ 1,000 incoming messages ≈ 50 billed requests (20:1) + a few connection requests: the free plan's 100,000/day covers
roughly 2,000 such evenings a day.

### What later tasks must respect
- **T3 (relay rooms)**: forward frames as opaque text to the other sockets of the same room
  id; never parse beyond the outer `Frame` shape (optional); store nothing (no content, no
  logs); cap frame size (64 KiB), devices per room (4) and frames per client; room ids are
  22-char base64url; hibernation API; check whether WebSocket auto-response pings keep
  sockets alive without waking the object before relying on them. Presence hints from the
  relay may be used, never trusted (liveness is proven end to end).
- **T4 (pairing)**: QR with the secret **in the fragment** (`#…k=<43 chars>`), cleared from the
  address bar after reading; an in-app scanner/paste because the camera may open Safari, not
  the installed app (separate storage). A **short typed code must not be the key**: a hostile
  relay that sees one frame could try all 8-digit codes offline in seconds. Recommendation:
  the short code only names a 2-minute pairing room (rendezvous); the two devices exchange
  ephemeral X25519 public keys (commit first, then reveal, as in Bluetooth numeric
  comparison), derive the room secret with HKDF from the shared secret and the transcript, and
  both show a **6-digit confirmation code** that the user compares; a relay in the middle has
  one chance in a million per attempt and a failure is visible. Feature-detect X25519; where
  missing, offer QR or copy/paste of the full secret only. (Built in M7c-T4b: see its addendum.) No PAKE: WebCrypto has none and
  building one means home-made group arithmetic or a new crypto dependency (rejected).
  Unlinking a device = new secret (new room) and re-pair the others; the removed device keeps
  only a dead room. Show linked devices (labels from `hello`). Say "your own devices".
- **T5 (screen/remote UI)**: read `filmTime()`, fall back to the device's own sync when it is
  null or the link is not `linked`; never block local features on the link; call `observe()`
  right after applying a command; offer only the buttons `commandBlock` allows; received cues
  are untrusted text (render as text), memory only.
- **M8-T5 (extension as source)**: the tab claims the source with the capabilities its adapter
  really has (YouTube: all three; a site that ignores commands: none), observes on `timeupdate`
  / `play` / `pause` / `seeked`, and never sends a tick per second.

### Addendum: relay rooms as built (M7c-T3, 2026-12-23)
No deviation from the decisions above. Details T3 fixed: path `/link/v1/rooms/<id>`, the room id
must be the canonical 22-character spelling of 16 bytes (last character A/Q/g/w); the Worker
checks `Origin` on the upgrade (browsers skip CORS for WebSockets); close codes `4400` bad
request, `4408` idle or dead, `4409` full (4 open sockets), `4413` frame over 64 KiB, `4429` too
fast (per socket 600-frame / 16 MiB bursts at 2 frames/s and 64 KiB/s, a new socket starting
with 200 frames, kept across
hibernation; per room 20 joins a minute; per client 30 attempts a minute per isolate).
Checked in the official docs: protocol pings and `setWebSocketAutoResponse` replies do not
wake a hibernated object; browsers cannot send protocol pings, so the adapter
(`@lumiglot/link-relay`) sends an app-level `ping` every 40 s that the runtime answers by
itself; Cloudflare closes WebSockets idle in both directions, so this keep-alive is needed
between anchors. The room closes a socket with no frame for 10 min, or with neither a frame nor
a keep-alive for 100 s (`getWebSocketAutoResponseTimestamp`). **Later tasks must keep a real
frame at least every few minutes from every linked device** (today: anchors every 30 s from
the source, clock pings every 2 min to it, discovery hellos ≤ 60 s while alone); a change to
the pinger must not go quieter than that. Presence is not reported by the relay (liveness stays
end to end). Tested on local workerd, including three `LinkDevice`s; the real edge (and a real
hibernation, which cannot be forced locally) only after deploy.
Follow-up for T5: `CueServer` sends a whole track in one loop; the adapter buffers up to 6 MiB
and drops beyond, so pacing the chunks (a few per tick) would make big tracks to several
screens smoother.

### Addendum: pairing as built (M7c-T4, 2026-12-23)
- Link: `<app url>#link=1&k=<secret, 43 chars>&c=<6 chars>`; `c` = first 36 bits of
  SHA-256("lumiglot-link/1 check " + secret), only to catch cut or mistyped links (not a MAC).
  The app takes the fragment before it renders and on `hashchange`, removes it with
  `replaceState`, and links only after the user taps "Link" (scanned, pasted or opened alike).
- Each pairing (and "unlink all") uses a new random device id, so the relay cannot tie rooms.
- The short code route is **not** built: split into M7c-T4b (same design as above).
- Linked devices are the ones met in the room (label from `hello`, last seen), kept locally.
- Goodbye: the room used to drop every frame from a socket that was no longer OPEN, so a
  `bye` sent right before the client's own close was lost (seen on workerd). The room now
  drops only frames of sockets it closed itself (flag kept in the attachment), and the browser
  adapter waits 300 ms before its close frame when it has just sent a frame, so the goodbye
  also reaches rooms deployed before this change. Without a goodbye peers notice after 5 min.

### Addendum: pairing with a short code as built (M7c-T4b, 2026-12-23)
Code in `packages/link/src/pairing/` (pure; transport, clock, randomness and the X25519 factory
injected), UI in `apps/pwa/src/link/Code*.tsx`. Follows the T4 recommendation, with one change.
- **Code**: 9 digits from `getRandomValues` (rejection sampling) + a Luhn check digit, shown
  "482 177 3050". Digits only (iPhone number pad, nothing ambiguous); the check digit catches
  every single-digit typo before anything goes to the network. One use: the shower makes a new
  code each time and leaves the room when the pairing ends.
- **Rendezvous room** = HKDF-SHA-256(code, info `lumiglot-pair/1 rendezvous`), 16 bytes: the
  same shape as a link room, so **the relay is unchanged** (same rooms, limits, kill switch; no
  deploy for this task). A relay without rooms gives the calm "cannot reach the link server"
  after 15 s.
- **Messages** (plaintext JSON, zod strict, ≤ 512 chars): `commit`, `key`, `reveal`, `confirm`,
  `secret`, `done`, `abort`; every device uses a fresh random 16-byte id per pairing.
  1. Shower: ephemeral X25519 key, `commit` c = SHA-256(fields("lumiglot-pair/1 commit", room,
     shower id, pkS)), repeated every 2 s **for the whole pairing** (so a late third device is seen).
  2. Enterer: answers the first commitment with `key` pkE (never before seeing one).
  3. Shower takes the first key, sends `reveal` pkS; the enterer checks it against c and that it
     is not its own key. Both compute X25519, refuse an all-zero result (also when the browser
     already refused small-order points), and derive with HKDF-SHA-256, ikm = shared secret,
     salt = SHA-256(fields("lumiglot-pair/1 transcript", room, "shower", id, "enterer", id, c, pkS,
     pkE)) (2-byte length before each field), info `lumiglot-pair/1 digits|mac|box`: 64 bits → 6
     digits (mod 10⁶), an HMAC-SHA-256 key and an AES-256-GCM key.
  4. Each user compares the 6 digits; "yes" sends `confirm` (HMAC of "confirm shower|enterer").
- **Change from the recommendation (why)**: the HKDF output is **not** the room secret. The
  shower may already be linked to other devices; the new device must join *that* room, not make
  the shower leave it. So once the shower's user said yes **and** a valid `confirm` came from the
  enterer, the shower seals its current room secret (or a new one if it was not linked, created
  only at that moment) under the box key (single plaintext per key, zero IV, fixed AAD) and sends
  `secret`. The enterer opens it only after its own user's yes (a `secret` before that is a
  protocol break → stop), stores it, and answers `done` (HMAC); the shower stores a new secret
  only on a valid `done`. Neither device stores or uses a room secret before both users said yes.
  From there it is the existing pairing (`pairWith`, new device id, roles, unlink, list).
- **Ends**: "No" or "Cancel" sends `abort` (best effort, repeated for 10 s) and both stop with a
  clear message. A second or changed commitment, a key from another device, or a `crowded` abort
  from anyone → "another device used this code", on both. A reveal that does not match the
  commitment, a MAC that does
  not verify, a box that does not open, a bad key → "messages were changed" (stop). Reflected own
  frames are ignored (own id), old frames addressed to other ids are ignored.
- **Timers**: code 2 min (shower) / 2 min after typing (enterer); enterer with no commitment for
  20 s → "no device shows this code"; once the digits show, 90 s to answer; no relay contact in
  15 s → network. Re-sends every 2 s (the relay keeps nothing).
- **Guessing odds**: 10⁹ codes. The room is open for at most 2 min + 90 s; the relay lets one
  client network try 30 rooms a minute per isolate (best effort), so ≈ 105 tries ≈ 10⁻⁷ for one
  pairing per address and isolate (a 10,000-address botnet ≈ 10⁻³). A hit only makes the
  attacker a third device: both sides stop, or (if the real device never comes) the user sees
  digits on one screen only. A relay can find the code from the room id offline; that gives it
  nothing more than being in the middle, which the 6 digits catch (1 in 10⁶ per attempt; the
  commitment stops it from choosing keys until the digits match).
- **Accepted**: aborts are not authenticated (anyone in the room can stop a pairing). If a
  hostile relay is in the middle and one user taps "yes" on mismatching digits, that device
  trusts the relay; the other device's "no" cannot reach it. X25519 is not post-quantum: a
  recorded rendezvous could later reveal the room secret to a quantum attacker (browsers offer no
  ML-KEM in WebCrypto yet; there is no forward secrecy anyway, §5); the QR route has no such step.
- **Feature detection**: `x25519Supported()` really generates two keys and agrees; where it fails
  the screen says so and keeps QR / scan / paste. Tested in Chromium only (unit tests on Node's
  WebCrypto, e2e with Playwright); not on a real iPhone or iPad.

## Consequences (good / bad)
- Good: one small pure package for every player; the relay learns only a room id, sizes and
  timing; all failure paths are tested with a simulated network; free-plan friendly traffic.
- Good: linking can never make the phone worse: every link state has a local fallback.
- Bad: a shared room secret means no cryptographic removal of a device without re-pairing, and
  no forward secrecy. Accepted for a user's own devices.
- Bad: one source at a time; no automatic failover (on purpose).
- Bad: numbers above are a simulation; real Safari timer throttling and render latency may add
  tens of ms.

## Alternatives considered
- **Subtitles by reference only**: rejected (TV channel case, per-device keys and quotas); kept
  as a per-provider fallback.
- **A tick per second from the source**: simple but 7,200 messages per film per device and a
  wake-up every second; anchors on change are as accurate.
- **Leader failover** (promote a screen when the source leaves): a screen does not know the
  film time; it would invent it. Rejected.
- **Short numeric code as the key**, or PBKDF2 over it: brute-forceable offline by the relay.
- **A PAKE (CPace/SPAKE2/OPAQUE) library**: a new crypto dependency for one screen; the SAS
  confirmation gives the same protection with WebCrypto only.
- **WebRTC first**: needs signalling anyway (the relay) and fails on many networks; later
  adapter behind the same port.
- **Per-device signing keys (Ed25519)**: protects against a device impersonating another, a
  threat that does not exist between one user's devices; revisit if rooms are ever shared.

### Addendum: screen mode as built (M7c-T5a, 2026-12-23)
- Two optional fields, compatible with the rest of v1: `WireCue.n` (the same line in the learner's language) and `anchor.held` (the source is looking for the position again). A build from before this change refuses frames that carry them (`invalid`); nobody had paired such builds beyond tests. `MAX_TRACK_BYTES` is 5 MiB (a track and its twin).
- A device only asks for and keeps subtitles after `setScreen(true)`; leaving forgets the track. `CueServer` queues chunks and sends 4 per tick (about a second), the same chunk is never queued twice.
- Source = a paired phone with a film open and a known clock; capabilities are all false (a TV cannot be controlled), its own play/pause/nudge/sync/jump travel as anchors. Held = `searchVisible` of the listening session.
- The subtitle mode of a screen is the screen's own (its dictionary, level and size live there; the learner sits in front of it). Screens look words up but never save, and keep subtitles in memory only.
- One tab per device holds a Web Lock (`lumiglot-link`); a second tab says so and takes over by itself when the first closes.
- Diagnostics: `link.state`, `link.role`, `link.source`, `link.offsetMs`, `link.lastCorrection` (no key, room, id or text).

### Addendum: the browser tab as source (M8-T5a, 2026-12-25)
Checked 2026-12-25 in the official docs (developer.chrome.com "Use WebSockets in service workers",
"The extension service worker lifecycle", "Manifest key", "chrome.offscreen"; MDN "Background scripts").
- **Protocol: unchanged (v1).** One read-only accessor was added to `LinkDevice` (`sourceAnchor`).
  The extension's `hello` says roles `["source", "screen"]` (a tab shows its own subtitles); a phone
  that listens to a TV says `["source", "remote"]` (M7c-T5). Roles stay informative, but the PWA now
  uses them for one UI choice: a screen **saves words** only when its source is a `screen` and not a
  `remote` (so next to a browser tab the phone saves; next to a listening phone the iPad still only
  looks up). Old peers are unaffected (no new field, no new message).
- **Where the socket lives: the service worker** (Chrome 116+, our `minimum_chrome_version`). Chrome
  keeps an extension service worker alive while WebSocket messages flow at least every 30 s; the
  extension's relay adapter sends its keep-alive every **20 s** (the docs' value; the PWA keeps
  40 s). Offscreen documents were rejected: no `offscreen.Reason` fits a WebSocket, and Chrome allows
  one offscreen document, which listening (M8-T4) already uses. An extension page was rejected: it
  would have to stay open. The web page never holds the socket (its CSP and origin play no part).
  The socket exists **only while a tab is shared**, so the worker is kept awake only then. If the
  worker is stopped anyway (browser update, crash), the shared tab id is in `storage.session`: the
  next event (the page script's port reconnects, the popup) starts the worker, it reconnects and the
  box's frame is asked to feed again (`onOwnerChange`).
- **Firefox: not supported for now.** Its background is an event page that unloads after a few
  seconds idle; MDN does not say a WebSocket keeps it, and its `moz-extension://<uuid>` origin is
  random per install, so the relay cannot allow "our" extension by origin. Allowing every
  `moz-extension://` origin would let any Firefox extension open rooms on our free-plan quota; with
  no written reason that this is safe and cheap, it is not done. The Firefox build says so (popup
  and link page) and connects nothing. The PWA and the Chrome extension are unaffected.
- **Chrome id**: a public `key` in the manifest (`apps/extension/src/link/extension-key.ts`) fixes the
  id `jnnnefjhadaeellfmpclbhnncjoeepgb` for unpacked and e2e builds, and the relay allows exactly
  `chrome-extension://jnnnefjhadaeellfmpclbhnncjoeepgb` (`LINK_EXTENSION_ORIGINS`). The key pair was
  generated in a pipe: the private half was never written, printed or kept (it is not needed to load
  the extension). **Store (M8-T7)**: the Chrome Web Store gives the item its own id and its own key
  at the first upload; the docs' workflow is to copy the dashboard's public key into `key` so local
  builds get the store id. So at M8-T7: upload without publishing, replace `EXTENSION_PUBLIC_KEY` and
  `EXTENSION_ID` with the dashboard's, and add that origin to the relay (keep or drop the dev id).
- **Pairing in the extension**: an extension page (`link.html`), never a web page or the popup.
  It shows the same QR/link as the PWA (`buildPairLink` moved to `@lumiglot/link`) and the short code
  as the **shower** (M7c-T4b, unchanged: commit-then-reveal, six digits compared on both sides; the
  phone gets the browser's secret only after both said yes). A code pairing that ends after the
  secret was sent but unconfirmed says "another device might have it: unlink". The secret, device id
  and label live in the **extension's own IndexedDB** (only extension pages and the worker can open
  it), not in `storage.local`, which page scripts can read and whose changes they receive. They are
  never sent to page scripts, logged or put in a message. Unlink deletes the secret first, then stops
  sharing (a failure keeps the button and says so). Once linked, the page keeps the QR (the room's
  key) hidden behind "Mostrar el código QR para vincular otro móvil", so opening it to stop sharing
  never shows the key to whoever sees the screen. **Accepted**: as in the PWA's QR route, showing the
  QR counts as linked (nothing confirms a scan); sharing with no phone in the room keeps one socket
  open, quietly, until the user stops (the link page says "your phone is not connected").
- **Sharing**: nothing connects until the user pairs **and** presses "Compartir esta pestaña con mi
  móvil" in the popup of a tab whose box is on. The share is pinned to that tab **and its site** (the
  popup reads it through `activeTab`): a page of another site in the same tab ends the share, so going
  elsewhere never sends another site's title or subtitles. Page scripts that are no longer the shared
  frame stop feeding at the background's answer. One tab at a time (sharing another one moves it);
  the shared tab shows a badge `⇄` and a tooltip; the popup and the link page say it; closing the
  tab, stop or unlink ends it (`release` + `bye`: the phone shows "the device left").
- **What is sent** (end to end encrypted, ADR-0009 §5): the film time, rate and play state, the
  capabilities, the **page title** (the adapter's title, ≤ 200 characters) and the subtitles in use
  (page track, or own file with its offset applied; native line when the page has a second track).
  **Never** audio, the page's URL, or other page text. The title can reveal what is being watched
  (or a private page's name) to the user's own linked devices; the relay cannot read it.
- **Commands from the phone**: the link applies its rules (term, `seq` order, TTL, capabilities,
  duplicates) in `LinkDevice`; the background hands an accepted command to the frame that holds the
  box of the shared tab only (`tabs.sendMessage` with its `frameId`); the page script checks it with
  zod (`play`, `pause`, `seek` + position, nothing else), and seeks are clamped to `[0, duration]`.
  A command cannot name a tab, a URL or a page: it can never navigate, open pages or act on another
  tab. Capabilities are the adapter's: play/pause and seek only when it really can.
- **Refused sites**: sharing needs a box in that tab, and the box never runs on refused sites
  (netflix.com as page or frame, ADR-0012/0014), so such a tab cannot be shared.
- **Permissions: none new.** A WebSocket needs no host permission (the relay checks `Origin`).
  `tabs.onRemoved`, `tabs.get` (for an id it already knows), `tabs.create` (opens our own page) and
  `action.setBadgeText` need none.
- **Before the relay is deployed** with the new origin, every socket of the extension is refused
  (403 before the upgrade): after three connections that never opened while online, the link page
  says "Cannot reach the link server… the server may not accept this version yet".
- Tested: unit (host with an in-memory room and a phone built from `@lumiglot/link`: time, cues,
  commands only to the shared tab, moving and stopping the share, refused relay), and e2e in Chromium
  with the real PWA as the phone through the local relay. Also e2e: the short code with the PWA typing it (both
  sides show the same six digits), in the screenshots run. Not tested: a real worker shutdown (in
  Playwright, `ServiceWorker.stopAllWorkers`, `Target.closeTarget` and serviceworker-internals did not
  stop the extension's worker, so the restore path is reasoned, not run), Firefox, the real store id.

### Addendum: a lost first anchor (M7c-T7, 2026-12-25)
Without its first anchor a follower has no film time and refuses remote commands until the 30 s keep-alive. The source already sent that anchor once more at the next tick and again when a device became live; with a few losses in a row that was not enough. Decision: the source alone sends the first anchor of a claim three more times (1.5, 3.5 and 7 s later, then never again). A follower on the older protocol ignores copies of a `rev` it has, so nothing changes for it, and a newer follower works with an older source. A follower-side "anchor?" request was rejected: it needs a new message that older devices cannot read, and with several devices every one would ask at once. Cost: at most 3 extra frames per claim, far under the relay's rate limits. Tests: `first-anchor.test.ts` (deterministic, 4 copies lost).

### Addendum: a lost hello leaves one side deaf (M7c-T8, 2026-12-25)
Liveness is one-sided: each device counts a peer live when that peer echoed its challenge. If the last hello of the handshake (the joiner's proof) and the source's later request for it (`#askProof`, at most every 5 s and only when the joiner's frames arrive) are both lost, the joiner counts the source live and shows "linked", while the source drops everything it sends. A follower only sends 4 pings when a peer becomes live and then one every 2 minutes, so nothing triggers another try: no clock offset, no film time, every command refused. Found in the simulation over seeds 1–60 (seed 47 for the iPhone, 22 and 31 for the iPad).
Decision: the pinger notes, per target, whether it ever answered since it became live (`ClockPinger.stalled`). While it has not, 3 s after the oldest unanswered ping the device proves itself again with an addressed hello with `live: false` ("please answer me", the existing meaning) and a fresh echo of the target's last known challenge, and sends up to 4 pings to that target alone, from 1 s later. Everything is per target (security review): each target has its own backoff (3, 3, 6, 12, 24, 48, 60, 60 s), at most 8 tries, ended only by a pong from that same target, by its rejoining (new session) or by our reconnection; the retry pings stop at its first answer. An answering peer neither resets nor shares a mute peer's backoff and gets no extra pings. A target that has answered once never triggers retries again in that session (a pong proves it counts us live), so lost routine pings cost nothing, and only live targets are re-proven (a source gone quiet is only pinged as before). Cost per mute target: 8 rounds of 1 hello + ≤ 4 pings (+ answers), about 40–80 frames spread over ~4 minutes, then nothing; worst case, a device with no source and 3 mute peers starts with 3 hellos + 3 pings/s for 4 s (well inside the relay's starting bucket of 200) and averages far under the relay's 2 frames/s per socket (`clock-pinger.test.ts` checks 2–3 targets, one mute: < 0.3 frames/s over 10 minutes).
Replay protection is unchanged: the receiving side runs no new code. The retry is the same frame any device already sends to answer or to ask for proof; it carries an echo of a challenge, so the receiver's rules apply as before: only an echo of its *current* challenge makes a session live, `floor` is still set from the proving hello, and rotation still voids old proofs. If the echo is stale (the target rotated), the target answers with its new challenge and the normal two-step exchange follows. A relay that replays or drops frames gains nothing new: replayed hellos of this session are refused by the replay window, those of old sessions never count, and a replayed hello can still make a receiver answer at most once a second per device (as before). Dropping frames can still keep two devices apart (it always could); now they keep trying, with backoff.
Compatibility: an older source receives only frames it already handles (it answers `live: false`), so a new phone recovers with an old source. An older phone with a new source behaves as today (the source never pings, so nothing changes on its side). Not on the wire: `LinkFacts.unansweredMs` (reports) and the PWA's "quiet" state (after 15 s without an answer, the link panel says "waiting for your other devices" and the phone's player line says "waiting" instead of "a screen follows"; existing ES/EN texts). A remote whose clock is unknown now says "still measuring the time" (`clock-unknown`) instead of "not supported": caps come from the source's latest anchor even before it is applied.
Not covered: both sides losing each other's challenge at once (neither counts the other) still waits for the source's next frame (`#askProof`; anchors at least every 30 s). Pre-existing, noted by the security review: a challenge rotates only when a live session is replaced or leaves, not when a device first becomes live, so the echo in a lost proof (and in each lost retry) stays valid; a relay that recorded it can replay it later to make that same session live again from that hello's `floor`. It gains little: that session is the real device's own, which then sends only pings, acks and cue requests (its commands need a clock), and the original lost proof already allowed this. Rotating on every new live session was not done here: it would void proofs of devices joining at the same time. Real WebSockets lose frames only around reconnections; this is simulated loss. Measured, "remote pause and seek" over seeds 1–60: before 4 failures (11, 18, 45, 47) plus 22 and 31 silently without film time on the iPad; after 3 (11, 18: an ack to the phone lost, command applied; 45: a play anchor and its repeat lost). Frames over the 60 runs: 2,929 → 2,957 (+28, all in seeds 22, 31, 47). Tests: `one-sided-liveness.test.ts` (deterministic, exact hellos dropped: proof + request, 3 proofs in a row, the source's hello), `clock-pinger.test.ts` (per-target backoff and cap, a mute peer among answering ones, no retries once answered).

