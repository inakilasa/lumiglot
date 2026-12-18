# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M5 (M0–M4 done except M3-T8 HUMAN; see docs/CHANGELOG-MILESTONES.md)
- Next task: M5-T4f (follow: narrowed `locate` on `lost`; split from T4e 2026-12-18)
- Branch: m5/t4e-follow-asr-confirm (PR open)

## Last session (max 5 bullets)
- M5-T4e: `AsrFollower` (follower-asr.ts) adds ASR to the envelope `Follower`; `judgeHypotheses` (follow-asr.ts) picks between 2 positions + 24 decoys, or `refuted`. Needs `SyncPorts.transcriber` + `FollowOptions.language`.
- Suspects: lock vs suspect on the last 8 s; strong suspect pick (≥ 0.8) or two disjoint windows → `relocated` `via: "asr"`; strong lock pick = a confirm.
- Resumes: guess vs "never paused" on the first 8 s of speech; "never paused" → `unpaused` (clock back to the no-pause clock); refuted → undone only if the next re-check is not a confirm, then `lost`. Closes the T4c far-seek gap (false pauses after seeks were more common than footnote 4 said: also ±15–25 s).
- follow-run.ts: an `EventQueue` (chunks, transcriptions, abort) instead of racing never-settling promises; one transcription at a time, stale (20 s) ones aborted and counted as errors, 3 → no more ASR. `MediaClock.freeze` now takes heard ms (+ `version`, `frozeAt`).
- Bench (ADR-0003 "ASR in the follow loop", 510 runs × 4 fake transcribers): 0 worse corrections; 0 runs worse than no loop (2 without ASR, still 2 with a looping transcriber); 0 of 120 real pauses undone, even with words from another scene.

## Blockers (needs human)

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
- M5-T4f: on `lost`, a `Listener` with a narrowed range (clock ± a few min) inside `follow`; reuse `LocateRun` pieces; `follower.ts` is at 299 lines (extend `AsrFollower` or extract first).
- M5-T6 CSP: `'wasm-unsafe-eval'`, `env.useWasmCache = false` (avoid blob: scripts), self-host pinned model files + ort WASM (no huggingface.co in connect-src), lazy `import()`, keep out of Workbox precache. GitHub Pages has no COOP/COEP → 1 thread (~2× slower).
- Lemmatizer bug: "changed" → "chang"; fix with failing test first. Review uses the surface form as lemma (switch to `isLikelyUnknown` + `lexemeMap`). Gaps: false friends surface-only; tense patterns miss "I'd finished", "would've".
- Project agents only load when the session starts in the repo; otherwise run their prompt via general-purpose.
