# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M7b done (M0–M7b done except human tasks M3-T8, M5-T7)
- Next task: M8-T1 (WXT skeleton + overlay). Maintainer: run listening next to the TV with the new diagnostics and paste the report (see Human to-do).
- Branch: m7b/t3-sync-diagnostics

## Last session (max 5 bullets)
- M7b-T3: `LocateOptions.probe` / `SyncSessionOptions.probe` → `SyncDiagnostics` (bounded) → `diagnosticFindings` + `formatReport` (plain text, no audio). `answerAsr` now says why it abstained (`reason`, `words`).
- PWA: "Sync diagnostics" (details under Listen, inside the focus-view controls; controls stay shown while it is open via `useFocusControls().pin`): live mic level, speech %, margin, ASR status/last words, findings, Copy report (textarea fallback). Mic reports the settings the browser actually applied (`micFacts`).
- Bench with harsher synthetic rooms (music 0–2 dB under speech, SNR 4 dB, TV at −40 dBFS) still locks 8–10/10 at 30 s, 0 wrong: the fixtures don't reproduce the real failure, so no sync fix was made; hypotheses are in the PR.
- Locate phase only: the follow loop does not report to the probe yet.

## Blockers (needs human)
- MILESTONE_DONE: M7b (maintainer review before M8)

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
- M7b-T3: start listening next to the TV, open "Sync diagnostics" under Listen, wait ≥ 1 min (or until it gives up), tap Copy report and paste it in an issue/chat. Try once without and once with the speech model downloaded.
- M3-T8 release v0.1: try the demo with a real film (sync drift, highlighting, saving), record the GIF (phone next to TV) as docs/screenshots/demo.gif, then tag v0.1.0.
- Import an exported `.apkg` into real Anki (desktop or AnkiDroid) and report if it fails (M4-T7b, only tested with SQLite/unzip).
- M5-T1: record 3 real clips with a phone next to a TV (quiet room, noisy room, music scene; 30–60 s each, own film copy, NOT committed if copyrighted) + note the true start time and subtitle file; rerun the bench on them, calibrate the ~+90 ms bias; measure battery over 30 min of listening (mid-range Android + iPhone). Include one 25 fps copy with 23.976 fps subtitles (rate drift, M5-T4d).
- M5-T2: run the Whisper benchmark page on a mid-range Android (Chrome, `adb reverse`) and an iPhone (Safari, HTTPS) for `tiny-fp32enc-wasm`, `base-fp32enc-wasm`, `tiny-fp32enc-webgpu`, `tiny-webgpu`, `base-webgpu`; paste the JSON results into ADR-0004 (how: scripts/asr-spike/README.md; what to confirm: ADR-0004 "Device run must confirm").
- Before v1.0: re-read the Wikimedia Terms of Use attribution wording for the dictionary data (ADR-0005).
- At the end of development: rotate the TMDB token and OpenSubtitles API key (pasted in chat).

## Notes for next session (max 5 bullets)
- With the maintainer's report: fix only what it proves, with a bench case (candidate causes listed in the M7b-T3 PR). `sync-engine.ts` is at ~298 lines: split before adding more.
- Follow-ups: show the gloss in the Saved list and the Anki "translation" field (not done, T3 scope); `PlayerScreen` builds `englishPack` for any track language, fix when adding other languages.
- Transcription runs on the main thread (~1.3–5 s per window): consider a module Worker if the phone UI stutters.
- Lemmatizer bug: "changed" → "chang" (failing test first). Project agents only load when the session starts in the repo.
