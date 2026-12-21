# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M7 (M0–M6 done except human tasks M3-T8, M5-T7)
- Next task: M7-T3 (word panel: dictionary lookup, uses `loadEnEsDictionary` + `lookupDictionary`).
- Branch: m7/t2-dictionary-pipeline (PR open)

## Last session (max 5 bullets)
- M7-T2: `scripts/build-en-es-dictionary.mjs` (pinned FreeDict 2026.12.07, SHA-512 + TEI SHA-256 both enforced, temp download deleted) → `data/en-es/dictionary.json` (1.23 MB raw, 438 KB gzip, 11,766 headwords) + LICENSE/SOURCE.md; README licence updated.
- Coverage of lemmas: top 5k 85 %, 10k 77 %, 25k 63 %; expressions 65 % (names `pn` dropped, hence below the ADR estimate).
- `packages/nlp/src/dictionary/` (zod format with caps, TEI line reader, builder; tests on a hand-made fixture), `apps/pwa/src/dictionary/loadDictionary.ts` (lazy `?url` asset, size cap). Workbox globs now include `json`.

## Blockers (needs human)

## Decisions taken (link ADR)
- ADR-0001 stack
- ADR-0002 subtitle API access: TMDB direct, OpenSubtitles via project relay (Cloudflare Worker, no keys/logs)
- ADR-0003 sync: VAD + envelope alignment; lock rule 30 s + margin ≥ 0.05 (revised M5-T3a), else 45 s / sliding, else ASR; follow loop: dead-band + two agreeing, suspects, `lost`, rate fit (M5-T4d)
- ADR-0004 ASR confirm (provisional until phone run): Whisper tiny multilingual fp32 enc + q8 dec via transformers.js, Xenova weights (Apache-2.0 / MIT)
- ADR-0005 offline dictionary: FreeDict eng-spa (CC BY-SA 4.0), data/en-es/ standalone asset
- data/en frequency list: FrequencyWords (CC BY-SA 4.0, kept separate from MIT code), approved by maintainer 2026-12-16
- English lemmatizer: own rule-based, no dependency (2026-12-16, see ROADMAP M4-T1)
- MWE lists: hand-written in code, not in data/ (2026-12-16, M4-T2)
- Maintainer 2026-12-18: T4c far-seek false-pause gap (2/30 runs) accepted for now, assigned to M5-T4e (closed by T4e with a transcriber)

## Human to-do (skipped, later tasks continue)
- M3-T8 release v0.1: try the demo with a real film (sync drift, highlighting, saving), record the GIF (phone next to TV) as docs/screenshots/demo.gif, then tag v0.1.0.
- Import an exported `.apkg` into real Anki (desktop or AnkiDroid) and report if it fails (M4-T7b, only tested with SQLite/unzip).
- M5-T1: record 3 real clips with a phone next to a TV (quiet room, noisy room, music scene; 30–60 s each, own film copy, NOT committed if copyrighted) + note the true start time and subtitle file; rerun the bench on them, calibrate the ~+90 ms bias; measure battery over 30 min of listening (mid-range Android + iPhone). Include one 25 fps copy with 23.976 fps subtitles (rate drift, M5-T4d).
- M5-T2: run the Whisper benchmark page on a mid-range Android (Chrome, `adb reverse`) and an iPhone (Safari, HTTPS) for `tiny-fp32enc-wasm`, `base-fp32enc-wasm`, `tiny-fp32enc-webgpu`, `tiny-webgpu`, `base-webgpu`; paste the JSON results into ADR-0004 (how: scripts/asr-spike/README.md; what to confirm: ADR-0004 "Device run must confirm").
- Before v1.0: re-read the Wikimedia Terms of Use attribution wording for the dictionary data (ADR-0005).
- At the end of development: rotate the TMDB token and OpenSubtitles API key (pasted in chat).

## Notes for next session (max 5 bullets)
- The dictionary asset is emitted/precached only once something imports `loadDictionary` (T3); checked with a temporary import: separate hashed .json, precached.
- Attribution text lives in data/en-es/SOURCE.md; show it in the word panel (T3).
- Transcription runs on the main thread (~1.3–5 s per window, 1 thread): consider a module Worker if the phone UI stutters.
- The ORT factory `.mjs` is not hash-checked (loaded by URL, same trust as app JS); model + WASM are.
- Try the real download + listening on a phone (M5-T2 human run).
- `lost` comes late; ASR `refuted` could raise it sooner (keep "never worse" in mind).
- Lemmatizer bug: "changed" → "chang" (failing test first). Project agents only load when the session starts in the repo.
