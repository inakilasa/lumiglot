# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M5 (M0–M4 done except M3-T8 HUMAN; see docs/CHANGELOG-MILESTONES.md)
- Next task: M5-T4e (follow: ASR confirmation of suspects and `lost`, plus the T4c far-seek false-pause gap)
- Branch: m5/t4d-follow-rate-drift (PR open)

## Last session (max 5 bullets)
- M5-T4d rate drift: `rate-drift.ts` (`fitRate`, `RateTracker`, `stretchActivity`); `MediaClock` has a rate (`setRate`), kept across pause/resume.
- Each re-check with margin ≥ 0.1 (confirm or mismatch) = observation (film time at window middle, absolute). Last 3–4 lined up (span ≥ 50 s, residuals ≤ 400 ms, slope 1–5 % off the clock, every step drifting the same way: a seek is a step, not a slope) → `rate` event, clock onto the line, trust on.
- Re-checks/pause checks resample the activity by the clock's rate. `FollowEnd.rateChanges`/`rate` added.
- Bench (ADR-0003 "Rate drift", 510 runs): 0 worse corrections; 0 rate changes on all 390 rate-1 runs; ±4.1–4.3 % over 250 s: median 230–430 ms end error vs 10.5 s with no loop.
- Known limit: a drifting film paused before the rate is found (first ~2 min) misses the pause (−4.1 % + pause: 2 of 3 profiles end ~37 s off, as with no loop, `lost`).

## Blockers (needs human)

## Decisions taken (link ADR)
- ADR-0001 stack
- ADR-0002 subtitle API access: TMDB direct, OpenSubtitles via project relay (Cloudflare Worker, no keys/logs)
- ADR-0003 sync: VAD + envelope alignment; lock rule 30 s + margin ≥ 0.05 (revised M5-T3a), else 45 s / sliding, else ASR; follow loop: dead-band + two agreeing, suspects, `lost`, rate fit (M5-T4d)
- ADR-0004 ASR confirm (provisional until phone run): Whisper tiny multilingual fp32 enc + q8 dec via transformers.js, Xenova weights (Apache-2.0 / MIT)
- data/en frequency list: FrequencyWords (CC BY-SA 4.0, kept separate from MIT code), approved by maintainer 2026-12-16
- English lemmatizer: own rule-based, no dependency (2026-12-16, see ROADMAP M4-T1)
- MWE lists: hand-written in code, not in data/ (2026-12-16, M4-T2)
- Maintainer 2026-12-18: T4c far-seek false-pause gap (2/30 runs) accepted for now, assigned to M5-T4e

## Human to-do (skipped, later tasks continue)
- M3-T8 release v0.1: try the demo with a real film (sync drift, highlighting, saving), record the GIF (phone next to TV) as docs/screenshots/demo.gif, then tag v0.1.0.
- Import an exported `.apkg` into real Anki (desktop or AnkiDroid) and report if it fails (M4-T7b, only tested with SQLite/unzip).
- M5-T1: record 3 real clips with a phone next to a TV (quiet room, noisy room, music scene; 30–60 s each, own film copy, NOT committed if copyrighted) + note the true start time and subtitle file; rerun the bench on them, calibrate the ~+90 ms bias; measure battery over 30 min of listening (mid-range Android + iPhone). Include one 25 fps copy with 23.976 fps subtitles (rate drift, M5-T4d).
- M5-T2: run the Whisper benchmark page on a mid-range Android (Chrome, `adb reverse`) and an iPhone (Safari, HTTPS) for `tiny-fp32enc-wasm`, `base-fp32enc-wasm`, `tiny-fp32enc-webgpu`, `tiny-webgpu`, `base-webgpu`; paste the JSON results into ADR-0004 (how: scripts/asr-spike/README.md; what to confirm: ADR-0004 "Device run must confirm").
- At the end of development: rotate the TMDB token and OpenSubtitles API key (pasted in chat).

## Notes for next session (max 5 bullets)
- M5-T4e: `answerAsr` with starts = lock vs suspect (decoys as in locate) instead of waiting for the next re-check; on `lost`, narrowed `locate`. Async in `Follower` (synchronous today, 299 lines: extract before adding). Could also catch the drifting-film early pause (ASR confirms the lock before the rate fit).
- M5-T6 CSP: `'wasm-unsafe-eval'`, `env.useWasmCache = false` (avoid blob: scripts), self-host pinned model files + ort WASM (no huggingface.co in connect-src), lazy `import()`, keep out of Workbox precache. GitHub Pages has no COOP/COEP → 1 thread (~2× slower).
- Lemmatizer bug: "changed" → "chang"; fix with failing test first. Review uses the surface form as lemma (switch to `isLikelyUnknown` + `lexemeMap`). Gaps: false friends surface-only; tense patterns miss "I'd finished", "would've".
- Project agents only load when the session starts in the repo; otherwise run their prompt via general-purpose.
