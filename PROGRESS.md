# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M7b done except human tasks (M0–M7 done except M3-T8, M5-T7). T10 (the app picks the speech model that fits) PR open.
- Next task: M7c-T1 (subtitle modes shared by every surface). Maintainer test on the iPhone 13 still pending, before M8.
- Branch: m7b/t10-model-fit

## Last session (max 5 bullets)
- T10 (ADR-0008): `chooseAsrModel(inputs)` is pure: language, platform class, memory/core hints, free storage, a ≤150 ms CPU timing in slices, installed models, device history, manual choice → pick or none + reason + per-model estimate. iPhone/iPad: Whisper never by itself; non-English films there get no model, said plainly.
- Offer card before any download (model, size, fit and speed in words, why, "estimate, not a guarantee"), one tap. "Choose another model" with honest warnings; "sound pattern only" and "let the app choose again".
- Crash mark per model (`{m, s}`), recorded once into `lumiglot.asr-history` (zod, bounded); legacy stage-only mark → Whisper if installed, else the only installed model. "Try again" per model. Deleting keeps the crash.
- Speed check: median window time ÷ audio over ≥ 8 windows > 1 → marked too slow (per model + speech-code version), told once with the number, re-chosen. Diagnostics: `asr.fit.inputs/choice/estimate/measured` (coarse).
- Numbers: measured (desktop Chromium peaks, window times, CPU reference 5.2 ms) vs assumed (budgets, thresholds) are listed in ADR-0008. E2E build uses a fixed CPU timing (`lumiglot.fake-cpu-slice-ms`).

## Blockers (needs human)

## Decisions taken (link ADR)
- ADR-0001 stack · ADR-0002 subtitle API access: TMDB direct, OpenSubtitles via project relay (no keys/logs)
- ADR-0003 sync: VAD + envelope alignment; lock rule 30 s + margin ≥ 0.05 (revised M5-T3a), else 45 s / sliding, else ASR; follow loop: dead-band + two agreeing, suspects, `lost`, rate fit (M5-T4d)
- ADR-0004 ASR confirm (provisional until phone run): Whisper tiny multilingual fp32 enc + q8 dec via transformers.js, Xenova weights (Apache-2.0 / MIT)
- ADR-0005 offline dictionary: FreeDict eng-spa (CC BY-SA 4.0), data/en-es/ standalone asset
- ADR-0006 text-first locate (M7b-T6): words find the film; envelope refines and is the blind fallback
- ADR-0007 Moonshine tiny for English films (M7b-T9): MIT weights + MIT conversion, WASM only, shorter windows; Whisper for other languages
- ADR-0008 the app estimates what fits and picks the speech model (M7b-T10); crash/slow history per model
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
- With the iPhone report: compare `asr.fit.estimate` with `asr.fit.measured`; adjust only the ASSUMPTION rows of ADR-0008 that it proves wrong (decision-table tests show what changes). Moonshine's invented words on noise: token log-prob filter is the follow-up if real rooms show it (ADR-0007).
- Fix only what reports prove, with a bench case. Known limits: ADR-0006 (blind locks ~1 in 8 wrong; text locks ~1 in 5 off 0.5–2.3 s), ADR-0003 addendum. `asr-runtime.ts` is at 300 lines: split before changing it.
- Follow-ups: gloss in Saved list / Anki field; `englishPack` built for any track language; version the `lumiglot-asr-code` SW cache name with the ORT version; lemmatizer "changed" → "chang" (failing test first); CI check that `dist` has no fake ASR. Project agents only load when the session starts in the repo.
