# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M5 (M0–M4 done except M3-T8 HUMAN; see docs/CHANGELOG-MILESTONES.md)
- Next task: M5-T7 is HUMAN; check ROADMAP for remaining M5 code tasks
- Branch: m5/t6b-transformers-transcriber (PR open)

## Last session (max 5 bullets)
- M5-T6b: `apps/pwa/src/asr/` (AsrBundle over two ModelStores, Cache Storage port, transformers.js Whisper `Transcriber` + lazy wrapper, service, `useAsrModel`), `AsrModelPanel` UI (size, Wi-Fi hint, progress, cancel, delete, offline), plugged into `useListening` (envelope-only fallback + note when the model cannot start).
- CSP `script-src 'self' 'wasm-unsafe-eval'`; transformers chunk out of precache (runtime CacheFirst); bundled 27 MB wasm dropped from `dist`.
- e2e build uses `VITE_FAKE_ASR=1` (fake model); real run done by hand under the production CSP (ADR-0004 M5-T6b note).
- Plain ORT WASM build (14 MB) instead of asyncify; real download is 80.7 MB, not 66 MB.

## Blockers (needs human)
- MILESTONE_DONE: M5 (maintainer review + M5-T7 real-world test before M6)

## Decisions taken (link ADR)
- ADR-0001 stack
- ADR-0002 subtitle API access: TMDB direct, OpenSubtitles via project relay (Cloudflare Worker, no keys/logs)
- ADR-0003 sync: VAD + envelope alignment; lock rule 30 s + margin ≥ 0.05 (revised M5-T3a), else 45 s / sliding, else ASR; follow loop: dead-band + two agreeing, suspects, `lost`, rate fit (M5-T4d)
- ADR-0004 ASR confirm (provisional until phone run): Whisper tiny multilingual fp32 enc + q8 dec via transformers.js, Xenova weights (Apache-2.0 / MIT)
- data/en frequency list: FrequencyWords (CC BY-SA 4.0, kept separate from MIT code), approved by maintainer 2026-12-16
- English lemmatizer: own rule-based, no dependency (2026-12-16, see ROADMAP M4-T1)
- MWE lists: hand-written in code, not in data/ (2026-12-16, M4-T2)
- Maintainer 2026-12-18: T4c far-seek false-pause gap (2/30 runs) accepted for now, assigned to M5-T4e (closed by T4e with a transcriber)

## Human to-do (skipped, later tasks continue)
- M3-T8 release v0.1: try the demo with a real film (sync drift, highlighting, saving), record the GIF (phone next to TV) as docs/screenshots/demo.gif, then tag v0.1.0.
- Import an exported `.apkg` into real Anki (desktop or AnkiDroid) and report if it fails (M4-T7b, only tested with SQLite/unzip).
- M5-T1: record 3 real clips with a phone next to a TV (quiet room, noisy room, music scene; 30–60 s each, own film copy, NOT committed if copyrighted) + note the true start time and subtitle file; rerun the bench on them, calibrate the ~+90 ms bias; measure battery over 30 min of listening (mid-range Android + iPhone). Include one 25 fps copy with 23.976 fps subtitles (rate drift, M5-T4d).
- M5-T2: run the Whisper benchmark page on a mid-range Android (Chrome, `adb reverse`) and an iPhone (Safari, HTTPS) for `tiny-fp32enc-wasm`, `base-fp32enc-wasm`, `tiny-fp32enc-webgpu`, `tiny-webgpu`, `base-webgpu`; paste the JSON results into ADR-0004 (how: scripts/asr-spike/README.md; what to confirm: ADR-0004 "Device run must confirm").
- At the end of development: rotate the TMDB token and OpenSubtitles API key (pasted in chat).

## Notes for next session (max 5 bullets)
- Transcription runs on the main thread (~1.3–5 s per window, 1 thread): consider a module Worker if the phone UI stutters.
- The ORT factory `.mjs` is not hash-checked (loaded by URL, same trust as app JS); model + WASM are.
- Try the real download + listening on a phone (M5-T2 human run).
- `lost` comes late; ASR `refuted` could raise it sooner (keep "never worse" in mind).
- Lemmatizer bug: "changed" → "chang" (failing test first). Project agents only load when the session starts in the repo.
