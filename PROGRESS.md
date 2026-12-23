# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M7c in progress. T1, T2 merged; M7c-T3 (relay rooms) PR open, NOT deployed (orchestrator deploys after merge: steps in the PR).
- Next task: M7c-T4 (pairing). Maintainer test on the iPhone 13 (T10 model offer) still pending, before M8.
- Branch: m7c/t3-relay-rooms

## Last session (max 5 bullets)
- apps/relay: `/link/v1/rooms/<22-char id>` → SQLite Durable Object `LinkRoom` (hibernation API, declared in `cloudflare.config.ts` `exports`, reached via `ctx.exports`); forwards opaque text frames to the other sockets only; stores nothing but the alarm; Origin check; limits + close codes 4400/4408/4409/4413/4429; dead sockets closed after 100 s without keep-alive; `roomsEnabled` kill switch. Subtitle routes unchanged.
- New `packages/link-relay`: `createRelayTransport` (TransportPort over WebSocket, keep-alive `ping` answered by the runtime, no own reconnection) + `/protocol` wire contract bundled by the Worker. Not started by the app yet.
- Tests: fake-socket room tests (forwarding, isolation, limits, flood, slow receiver, idle/dead, hibernation wake) and `room.workerd.test.ts` on real local workerd via the Vite plugin (no install scripts needed), incl. three `LinkDevice`s linking, a pause command and a 3,000-cue track through a room. A real hibernation and the real edge are only testable after deploy.
- Reviews: code-reviewer + security-auditor, fixes applied (dead sockets, buckets across hibernation, IPv6 /64, path in relay URL).

## Blockers (needs human)

## Decisions taken (link ADR)
- ADR-0001 stack · ADR-0002 subtitle API access: TMDB direct, OpenSubtitles via project relay (no keys/logs)
- ADR-0003 sync: VAD + envelope alignment; lock rule 30 s + margin ≥ 0.05 (revised M5-T3a), else 45 s / sliding, else ASR; follow loop: dead-band + two agreeing, suspects, `lost`, rate fit (M5-T4d)
- ADR-0004 ASR confirm (provisional until phone run): Whisper tiny multilingual fp32 enc + q8 dec via transformers.js, Xenova weights (Apache-2.0 / MIT)
- ADR-0005 offline dictionary: FreeDict eng-spa (CC BY-SA 4.0), data/en-es/ standalone asset
- ADR-0006 text-first locate (M7b-T6): words find the film; envelope refines and is the blind fallback
- ADR-0007 Moonshine tiny for English films (M7b-T9), WASM only; Whisper for other languages · ADR-0008 app picks the speech model that fits (M7b-T10) · ADR-0009 linked devices: roles, protocol, clock, E2E (M7c-T2)
- data/en frequency list: FrequencyWords (CC BY-SA 4.0, kept separate from MIT code), approved by maintainer 2026-12-16
- English lemmatizer: own rule-based (M4-T1); MWE lists hand-written in code (M4-T2)

## Human to-do (skipped, later tasks continue)
- T10: on the iPhone 13, open an English film and try listening with the model the app proposes (it should offer Moonshine; tap its Download, then Start listening, wait 2 min). If the page reloads, the next visit says so. Either way open "Sync diagnostics", Copy report and send the `asr.previousCrash`, `asr.fit.*`, `asr.loadMs` and `asr.windowMs` lines. Then, if Whisper is still on the phone, delete it from "Also on this device" if you don't need it.
- M7b-T3: start listening next to the TV, open "Sync diagnostics" under Listen, wait ≥ 1 min (or until it gives up), tap Copy report and paste it in an issue/chat. Try once without and once with the speech model downloaded.
- M3-T8 release v0.1: try the demo with a real film (sync drift, highlighting, saving), record the GIF (phone next to TV) as docs/screenshots/demo.gif, then tag v0.1.0.
- Import an exported `.apkg` into real Anki (desktop or AnkiDroid) and report if it fails (M4-T7b, only tested with SQLite/unzip).
- M5-T1: record 3 real clips with a phone next to a TV (quiet room, noisy room, music scene; 30–60 s each, own film copy, NOT committed if copyrighted) + note the true start time and subtitle file; rerun the bench on them, calibrate the ~+90 ms bias; measure battery over 30 min of listening (mid-range Android + iPhone). Include one 25 fps copy with 23.976 fps subtitles (rate drift, M5-T4d).
- M5-T2: run the Whisper benchmark page on a mid-range Android (Chrome, `adb reverse`) and an iPhone (Safari, HTTPS) for `tiny-fp32enc-wasm`, `base-fp32enc-wasm`, `tiny-fp32enc-webgpu`, `tiny-webgpu`, `base-webgpu`; paste the JSON results into ADR-0004 (how: scripts/asr-spike/README.md; what to confirm: ADR-0004 "Device run must confirm").
- Before v1.0: re-read the Wikimedia Terms of Use attribution wording for the dictionary data (ADR-0005). At the end of development: rotate the TMDB token and OpenSubtitles API key (pasted in chat).

## Notes for next session (max 5 bullets)
- T4/T5: use `createRelayTransport({ relayUrl: DEFAULT_RELAY_URL, onClosed })`; show `full` ("4 devices already") from `onClosed`. Add `wss://<relay host>` explicitly to `connect-src` in apps/pwa/csp.ts (CSP3 lets https sources match wss, older Safari may not). X25519 browser versions NOT confirmed (feature-detect).
- Apps must fall back to their own sync whenever `filmTime()` is null or the link is not `linked`; call `observe()` right after applying a command. Every linked device must keep sending a real frame every few minutes (relay idle close at 10 min; ADR-0009 addendum).
- T5 follow-up: `CueServer` sends a whole track in one loop; pace chunks (adapter drops beyond 6 MiB buffered).
- Known limits: ADR-0006 (blind locks ~1 in 8 wrong), ADR-0003 addendum. `asr-runtime.ts` and `packages/link/src/device.ts` are near 300 lines: split before changing them.
- Follow-ups: gloss in Saved list / Anki; `englishPack` for any language; version the ASR SW cache with ORT; lemmatizer "changed" → "chang"; CI check for fake ASR in `dist`.
