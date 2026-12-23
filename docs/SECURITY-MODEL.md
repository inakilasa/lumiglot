# Security model

## Assets
User vocabulary & history (personal), user API keys, microphone audio, the user's browser session on streaming sites (extension), the repo/CI supply chain.

## Threats → controls
| Threat | Control | Where enforced |
|---|---|---|
| XSS via subtitle/provider/LLM text | Render as text only; strict CSP (no inline script, no eval); lint rule bans innerHTML/dangerouslySetInnerHTML | Biome rule, code-reviewer, security-auditor |
| Prompt injection inside subtitles | Data in delimited blocks, fixed system prompt, schema-only JSON output (zod), LLM has no tools, output only displayed | packages/llm + red-team fixtures (LLM-T2, deferred) |
| API key leak | Keys in a separate IndexedDB (`lumiglot-keys`), never in backups/URLs/logs/errors, masked inputs never echo stored values, each key sent only to its own host, "delete all keys" button; OpenSubtitles password used once for a token, never stored | core `openKeyStore`, ProviderCtx.getSecret, tests + e2e |
| Relay abuse / key exposure (ADR-0002) | Relay holds no keys; user credentials forwarded only to the API host; allowlisted routes with zod-validated bodies; download hosts re-checked on each redirect (max 2); `no-store` subrequests; CORS origin allowlist (not auth: abuse bounded by free-plan quota); no cookies, size caps, timeout; Workers logs/traces/logpush off | apps/relay tests + security-auditor |
| Malicious subtitle file (DoS) | Size and cue limits, linear-time parsing, fuzz/property tests | packages/subtitles |
| Audio privacy | ASR on device; no network calls from sync package (dep rule); visible mic indicator; auto-stop | dependency-cruiser + UI |
| Over-privileged extension | Minimal permissions, optional host permissions, tabCapture only on user gesture, sender checks on messages | ADR + security-auditor |
| DRM / ToS breach | Never read streams; only visible captions or tab audio | apps/extension/CLAUDE.md |
| Tampered model files | Pinned hashes for downloaded ASR models | packages/sync |
| Supply chain | Lockfile, Dependabot, pinned action SHAs, CodeQL, OpenSSF Scorecard, npm provenance, minimal deps | .github/ |
| Malicious PR / workflow abuse | No `pull_request_target` with PR checkout; least-privilege `permissions`; AI workflows only for trusted authors; approval for first-time contributors | .github/workflows |
| Agent mistakes | Claude Code deny rules (secrets, force push, curl, publish), Stop hook (verify), reviewer subagents, human gate per milestone | .claude/ |

## Reporting
See SECURITY.md (GitHub private vulnerability reporting).

## PWA Content-Security-Policy (M0-T5)
- Defined in `apps/pwa/csp.ts`, injected as a `<meta>` tag in production builds only (Vite dev needs inline code).
- Meta CSP cannot set `frame-ancestors` or other header-only directives; static hosting (GitHub Pages) cannot add headers. Add them as HTTP headers if the app moves to a host that allows it.
- `style-src 'self'`: no inline `style=` attributes or injected `<style>`; use CSS classes. Never add `unsafe-inline`/`unsafe-eval`.
- `connect-src 'self'`: each external provider/LLM host is added explicitly, with an ADR.

## Microphone (M5-T5)
- The mic is requested only after a tap on "Start listening" and, the first time, after the on-device privacy notice ("processed on this phone, never sent anywhere"). Consent is kept in `localStorage` (`lumiglot.mic`, validated on read; anything unexpected = not consented).
- A visible "Listening" indicator and a Stop button show while the mic is open. All tracks are stopped and the AudioContext closed on stop, unmount, `visibilitychange` to hidden (screen lock, tab switch), when the audio track ends, when locating gives up (3 min) and after 10 min of film pause.
- On-device ASR (M5-T6b) adds only `'wasm-unsafe-eval'` to `script-src` (WebAssembly compile; no eval, no `blob:`). The onnxruntime factory `.mjs` is loaded by URL from our origin without a hash check (same trust as app JS); model files and the WASM binary are SHA-256 verified on every read. Since M7b-T7 transcription runs in a same-origin module worker (`speech-worker.ts`, was `whisper-worker.ts`; no `blob:`; `worker-src 'self'` unchanged). A worker loaded by URL is not covered by the page's `<meta>` CSP, so it disables fetch/XHR/WebSocket/EventSource, nested workers and `URL.createObjectURL` in code before loading the runtime (`worker-lockdown.ts`); it reads model bytes only through its own verifying `ModelStore`. Messages are zod-validated both ways; replies carry error codes, never messages. The warm-up clip `asr/probe-en.pcm` (LibriSpeech, CC BY 4.0) is fetched from our origin and SHA-256 checked; the measured backend choice is stored in `localStorage` keyed by the user-agent string and never reported. The optional WebGPU runtime (asyncify binary) is pinned in the same manifest and replaces the plain binary only after its hash verified. Since the iPhone hotfix (2026-12-22) nothing loads the model before the user starts listening (no warm-up), WebGPU is used and measured only after the user asked for it (`lumiglot.asr-webgpu`) and never on iPhone/iPad, and `localStorage` holds a crash mark `lumiglot.asr-active` whose value is only a load stage name (`load`, `read-files`, `create-session`, `first-window`, `session`, `probe`); it is shown in the local diagnostics report (`asr.previousCrash`) and never sent anywhere. `ModelStore.status()` trusts the presence of a cache entry (entries are written only after verification); every `read()` still re-hashes before the runtime sees a byte. Load-stage messages from the worker are zod-validated like the rest (an unknown stage ends the worker).
- Several speech models (M7b-T9, ADR-0007): Whisper tiny and Moonshine tiny (English films) are pinned in the same manifest (repo, 40-hex revision, SHA-256 and size per file; model ids are a closed set, folders are validated: no `..`, no nesting, not `ort/`/`licenses/`), mirrored by the same build script (it also checks each file URL is pinned to its model's repo and revision) and stored in Cache Storage under their own folder (`asr/model/` for Whisper, unchanged so existing installs keep working; `asr/models/moonshine-tiny/`). Every read re-hashes, the runtime may not fetch, the worker stays locked down, the CSP is unchanged and nothing new is requested at run time. The worker's `load` message names the model (zod enum of the manifest ids); Moonshine runs on WASM only (never WebGPU, never the probe). Deleting a model removes all its files; the shared onnxruntime binary and the code cache go with the last model (no orphan files). No model is downloaded without the user's tap; the choice is `chooseAsrModel` (film language + what is installed). Moonshine output is untrusted text like Whisper's: capped by the worker protocol and the engine, plus guards against its loops and invented text (`asr-guards.ts`).
- Capture runs in an AudioWorklet loaded from the same-origin file `mic-worklet.js` (public/): the strict CSP is unchanged (`script-src 'self'`; no `blob:`, no `unsafe-*`). getUserMedia needs no CSP directive.
- Permissions-Policy: a `<meta>` cannot set it and GitHub Pages sends no such header, so the default policy applies (microphone allowed for the top-level page, denied to cross-origin iframes). If the app moves to a host that allows headers, send `Permissions-Policy: microphone=(self)`.
- The audio never leaves the page: no network in `@lumiglot/sync` (lint + dependency rule) and the worklet only posts to its own page.

## Backups (M1-T4)
- Backup files are untrusted: apps refuse files over `MAX_BACKUP_BYTES` (50 MB) before `JSON.parse`; `importBackup` validates with zod (row caps, total cue budget, unique ids, references, bounded JSON without `__proto__`/`constructor`/`prototype` keys) and writes in one transaction.
- `BackupError` carries paths and messages only, never the invalid values.

## Linked devices (M7c-T2, ADR-0009)
Assets: what the user watches (title, track), subtitles, looked-up/saved words, playback commands, the room secret. Code: `packages/link` (pure, no network; transports injected).

| Threat | Control |
|---|---|
| Hostile or curious relay reads content | AES-256-GCM per sender session, keys from HKDF of a 32-byte secret; the relay sees only the room id (HKDF output), random device/session ids, sequence numbers, sizes and timing. Simulation test checks no plaintext crosses the relay. |
| Relay learns the secret | Secret never sent: only in the URL fragment / QR / in-app transfer (T4); room id is one-way. |
| Relay tampers, moves or forges frames | GCM tag over ciphertext + AAD (version, room, device, session, sequence); forged frames are dropped before any state is kept. Metadata it still sees: room id, sizes, timing, and a random device id that stays the same across that device's reconnections. |
| Relay replays frames | Per-session 512-wide replay window; a session must echo this device's fresh challenge before anything but `hello` counts, and only frames from that proof on (sequence floor) count, also after our own reconnection; the challenge changes whenever a live session ends, so an old proof cannot revive a replaced session; live sessions are never evicted from the 16-entry window table (simulated: 20 old sessions + the live one replayed → nothing delivered); commands also expire (4 s on the source clock) and are ordered per remote session. |
| Someone guesses a room | Room id = 128-bit HKDF output of a 256-bit secret: not guessable; joining without the secret yields only undecryptable frames. The room still caps devices (4), joins and frames (T3, below). |
| Short typed pairing code brute-forced | The code must not be the key. T4: code = rendezvous only + X25519 exchange, **commit-then-reveal**, the 6-digit confirmation is a hash of the transcript and the user compares it (1 in 10⁶ per MITM attempt, visible; without the commitment a MITM could grind keys offline); otherwise QR / full secret. |
| Leaked QR or link | It is the room key: anyone holding it can join until the user unlinks (= new secret, re-pair). T4: QR shown only on demand, short-lived pairing screen, fragment cleared from the address bar, never logged. |
| Removed or lost device | Shared secret: removal = new room secret and re-pair of the others; the removed device keeps only a dead room. No forward secrecy: a leaked old secret decrypts recorded traffic of that room. |
| Flooding by the relay or a peer | Frame ≤ 64 KiB, message ≤ 40 KiB, zod caps on every field, track ≤ 10,000 cues / 3 MiB, 16 sender sessions, 256 remembered command ids, hello answers ≤ 1 / s and proof requests ≤ 1 / 5 s per device, cue serving ≤ once / 10 s per device; decoding never throws. Relay side: see the room table below. |
| A paired device impersonates another | Accepted: all paired devices are the same user's; no per-device signatures (ADR-0009). |
| Stale command after reconnection | Never queued; TTL on the source clock; previous sessions are not live. |
| Received subtitles/labels used for XSS | Untrusted text: render as text only (T5), memory only, never into library/exports. |

### Relay rooms (M7c-T3)
Code: `apps/relay/src/rooms` (Worker route + `LinkRoom` Durable Object), `packages/link-relay` (browser adapter). The room is a dumb pipe: end-to-end encryption above is what protects content.

| Threat | Control |
|---|---|
| Relay keeps or leaks content | The room forwards text frames as they are and never parses them; nothing is written to storage except the idle-check alarm time; per socket only a random id, "last frame at" and its rate buckets in the hibernation attachment; Workers logs, traces and logpush stay off and the code has no `console` calls. Room ids, IPs and frames are never logged. |
| Other web pages use the room through a visitor's browser | Browsers do not apply CORS to WebSockets, so the Worker checks `Origin` on the upgrade against the app origins (same list as the subtitle routes); extension origins get their own documented list (empty until M8). Not authentication: a non-browser client can send any Origin, bounded by the limits below. The `http://localhost:5173/4173` dev origins stay allowed in production (as for subtitle CORS): an unrelated local page can only use quota, never read a room. |
| Malformed or hostile requests | Room id must be 22 canonical base64url characters (16 bytes), no query string, GET + `Upgrade: websocket` only; anything else → HTTP 403/426/404 or an upgrade closed at once with `4400`. Subtitle routes are untouched (separate path). |
| Flooding sender / quota abuse (Free plan: 100,000 DO requests/day, incoming messages billed 20:1; 100,000 Worker requests/day shared with subtitles) | Per socket: ≤ 64 KiB per frame (`4413`), binary refused (`4400`), token buckets of 600 frames (2/s) and 16 MiB (64 KiB/s) → `4429`, kept in the hibernation attachment so going quiet until the object hibernates does not refill them; frames still in flight from a closed sender are dropped. Per room: ≤ 4 open sockets (`4409`), ≤ 20 connection attempts a minute (`4429`; memory only). Per client (IPv4 address / IPv6 /64): ≤ 30 attempts a minute per Worker isolate (memory only, best effort: Cloudflare runs many isolates; oldest entries evicted). Idle sockets (no frame for 10 min) and dead ones (no frame or keep-alive for 100 s) closed (`4408`). Residual: one socket at the sustained limit ≈ 8,600 DO requests a day; many connections can still spend the account's daily quota (as plain HTTP to the subtitle routes always could), which also stops subtitles until 00:00 UTC; apps then stay standalone (ADR-0009 §7). |
| A receiver that is slow or gone | Sends to each other socket are independent (`try/catch`); one failing socket never stops the others or closes the sender. A device that dropped off without closing is closed after 100 s without keep-alive (at the next join or check), so it cannot lock a full room. The adapter drops frames (does not queue) beyond 4 MiB waiting on its own uplink. |
| Keep-alive used to wake / bill the room | The keep-alive is a fixed `ping` string answered by the runtime's WebSocket auto-response: it does not wake the object or bill duration (official docs, 2026-12-23) and is never forwarded. |
| Echo / cross-room leaks | A frame goes only to the other open sockets of the same Durable Object (one object per room id); never back to its sender, compared by object and by a random per-socket id kept in the attachment (so it holds whatever objects the runtime hands back after a hibernation). Tested on the real runtime (workerd). |
