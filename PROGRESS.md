# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M7b (M0–M7 done except human tasks M3-T8, M5-T7). iPhone hotfix #92, #93 merged; M7b-T9 (Moonshine) PR open.
- Next task: M7b-T10 (the app estimates what fits and picks the speech model). Then maintainer test on the iPhone 13, before M8.
- Branch: m7b/t9-moonshine-tiny

## Last session (max 5 bullets)
- T9 (ADR-0007): Moonshine tiny (onnx-community conversion, MIT, 55.2 MB, pinned) as a second model; English film → Moonshine offered, other languages → Whisper (`chooseAsrModel`, the one function T10 replaces). Installed Whisper keeps `asr/model/` and keeps working.
- Manifest v2 (`models[]`), one `ModelStore` per model, shared ORT binary removed with the last model; worker `load` names the model; Moonshine WASM only, guards (no < 1 s windows, 6 tokens/s cap, loops collapsed, too many words abstain), shorter text windows (2 s / 1 s / max 6 s) carried by `Transcriber.windows`.
- Bench (ADR-0006 text bench, real Moonshine output): fresh hold-out run once, 0 wrong scenes; with the cost model 0 undecided (Whisper 14) and faster everywhere. First hold-out with Whisper's windows had 1 wrong scene (Moonshine invents fluent words on noise): documented as a known risk. Memory (Chromium desktop, NOT iOS): renderer peak 599 MB Moonshine vs 1,182 MB Whisper; window 192 ms vs 2.2 s.

## Blockers (needs human)

## Decisions taken (link ADR)
- ADR-0001 stack
- ADR-0002 subtitle API access: TMDB direct, OpenSubtitles via project relay (Cloudflare Worker, no keys/logs)
- ADR-0003 sync: VAD + envelope alignment; lock rule 30 s + margin ≥ 0.05 (revised M5-T3a), else 45 s / sliding, else ASR; follow loop: dead-band + two agreeing, suspects, `lost`, rate fit (M5-T4d)
- ADR-0004 ASR confirm (provisional until phone run): Whisper tiny multilingual fp32 enc + q8 dec via transformers.js, Xenova weights (Apache-2.0 / MIT)
- ADR-0005 offline dictionary: FreeDict eng-spa (CC BY-SA 4.0), data/en-es/ standalone asset
- ADR-0006 text-first locate (M7b-T6): words find the film; envelope refines and is the blind fallback
- ADR-0007 Moonshine tiny for English films (M7b-T9): MIT weights + MIT conversion, WASM only, shorter windows; Whisper for other languages
- data/en frequency list: FrequencyWords (CC BY-SA 4.0, kept separate from MIT code), approved by maintainer 2026-12-16
- English lemmatizer: own rule-based, no dependency (M4-T1); MWE lists hand-written in code, not in data/ (M4-T2)
- Maintainer 2026-12-18: T4c far-seek false-pause gap (2/30 runs) accepted for now, assigned to M5-T4e (closed by T4e with a transcriber)

## Human to-do (skipped, later tasks continue)
- iPhone hotfix + T9: on the iPhone 13, open an English film, download the speech model it offers (Moonshine, ~69 MB), tap Start listening, wait 2 min. If the page reloads, the next visit says so: open "Sync diagnostics", Copy report and send the `asr.previousCrash` line (stage). If it survives, send `asr.loadMs` and `asr.windowMs`.
- M7b-T3: start listening next to the TV, open "Sync diagnostics" under Listen, wait ≥ 1 min (or until it gives up), tap Copy report and paste it in an issue/chat. Try once without and once with the speech model downloaded.
- M3-T8 release v0.1: try the demo with a real film (sync drift, highlighting, saving), record the GIF (phone next to TV) as docs/screenshots/demo.gif, then tag v0.1.0.
- Import an exported `.apkg` into real Anki (desktop or AnkiDroid) and report if it fails (M4-T7b, only tested with SQLite/unzip).
- M5-T1: record 3 real clips with a phone next to a TV (quiet room, noisy room, music scene; 30–60 s each, own film copy, NOT committed if copyrighted) + note the true start time and subtitle file; rerun the bench on them, calibrate the ~+90 ms bias; measure battery over 30 min of listening (mid-range Android + iPhone). Include one 25 fps copy with 23.976 fps subtitles (rate drift, M5-T4d).
- M5-T2: run the Whisper benchmark page on a mid-range Android (Chrome, `adb reverse`) and an iPhone (Safari, HTTPS) for `tiny-fp32enc-wasm`, `base-fp32enc-wasm`, `tiny-fp32enc-webgpu`, `tiny-webgpu`, `base-webgpu`; paste the JSON results into ADR-0004 (how: scripts/asr-spike/README.md; what to confirm: ADR-0004 "Device run must confirm").
- Before v1.0: re-read the Wikimedia Terms of Use attribution wording for the dictionary data (ADR-0005). At the end of development: rotate the TMDB token and OpenSubtitles API key (pasted in chat).

## Notes for next session (max 5 bullets)
- T10: `apps/pwa/src/asr/model-choice.ts` is the chooser to replace; no crash memory per model yet (the crash mark is global). Moonshine's invented words on noise: a token log-prob filter (`return_dict_in_generate`, `output_scores`) is the follow-up if real rooms show it (ADR-0007).
- With the maintainer's report: fix only what it proves, with a bench case. Known limits (ADR-0006): blind locks still wrong ~1 in 8 on read speech; text locks ~1 in 5 are 0.5–2.3 s off until the follow loop corrects them. T5 limits: ADR-0003 addendum.
- Follow-ups: gloss in Saved list / Anki field; `englishPack` built for any track language; version the `lumiglot-asr-code` SW cache name with the ORT version (stale factory .mjs after an upgrade); lemmatizer "changed" → "chang" (failing test first). Project agents only load when the session starts in the repo.
