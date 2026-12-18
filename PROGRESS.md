# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M5 (M0–M4 done except M3-T8 HUMAN; see docs/CHANGELOG-MILESTONES.md)
- Next task: M5-T4d (follow: rate drift); M5-T4c split 2026-12-17 into T4c (mismatches, done) / T4d (rate drift) / T4e (ASR in follow + `lost`)
- Branch: m5/t4c-follow-mismatch-rate (PR open)

## Last session (max 5 bullets)
- Mismatch → `Suspect` (film time at the window end). The next re-check jumps the clock (`relocated`) only if its lock check is a mismatch at the suspect with margin ≥ 0.2 and a narrow `verifyLock` around the suspect confirms (`relocation`, pure). Unsure keeps the suspect once; confirm/freeze/resume clear it.
- 3 mismatches without a confirm or jump → `lost` once (clock unchanged; the app should re-run `locate`). `FollowEnd.relocations` added.
- An `ambiguous` re-check now withdraws pause trust: an undetected seek of 2 min made false pauses in 11/30 runs, now 2/30 (the ones before the first post-seek re-check; known gap → T4e).
- Bench (ADR-0003 "Acting on mismatches", 390 runs): 0 worse jumps/corrections; lock ±5/−20 s and seek +15 s: 100 % found, median 60–130 ms; seek −25 s: 27/30.
- `followSettings`/`verifySettings` moved to `follow-settings.ts` (follower.ts stays < 300 lines).

## Blockers (needs human)

## Decisions taken (link ADR)
- ADR-0001 stack
- ADR-0002 subtitle API access: TMDB direct, OpenSubtitles via project relay (Cloudflare Worker, no keys/logs)
- ADR-0003 sync: VAD + envelope alignment; lock rule 30 s + margin ≥ 0.05 (revised M5-T3a), else 45 s / sliding, else ASR
- ADR-0004 ASR confirm (provisional until phone run): Whisper tiny multilingual fp32 enc + q8 dec via transformers.js, Xenova weights (Apache-2.0 / MIT)
- data/en frequency list: FrequencyWords (CC BY-SA 4.0, kept separate from MIT code), approved by maintainer 2026-12-16
- English lemmatizer: own rule-based, no dependency (2026-12-16, see ROADMAP M4-T1)
- MWE lists: hand-written in code, not in data/ (2026-12-16, M4-T2)

## Human to-do (skipped, later tasks continue)
- M3-T8 release v0.1: try the demo with a real film (sync drift, highlighting, saving), record the GIF (phone next to TV) as docs/screenshots/demo.gif, then tag v0.1.0.
- Import an exported `.apkg` into real Anki (desktop or AnkiDroid) and report if it fails (M4-T7b, only tested with SQLite/unzip).
- M5-T1: record 3 real clips with a phone next to a TV (quiet room, noisy room, music scene; 30–60 s each, own film copy, NOT committed if copyrighted) + note the true start time and subtitle file; rerun the bench on them, calibrate the ~+90 ms bias; measure battery over 30 min of listening (mid-range Android + iPhone).
- M5-T2: run the Whisper benchmark page on a mid-range Android (Chrome, `adb reverse`) and an iPhone (Safari, HTTPS) for `tiny-fp32enc-wasm`, `base-fp32enc-wasm`, `tiny-fp32enc-webgpu`, `tiny-webgpu`, `base-webgpu`; paste the JSON results into ADR-0004 (how: scripts/asr-spike/README.md; what to confirm: ADR-0004 "Device run must confirm").
- At the end of development: rotate the TMDB token and OpenSubtitles API key (pasted in chat).

## Notes for next session (max 5 bullets)
- M5-T4d rate drift: 25 vs 23.976 fps = ~1.2 s per 30 s, leaves the ±1.5 s band within a minute: estimate the rate from 2–3 applied offsets (`MediaClock` is rate 1 today) or shorten the cadence while offsets keep growing. Watch the jump rule: a fast-drifting clock must not look like a suspect.
- M5-T4e: `answerAsr` with starts = lock vs suspect (decoys as in locate) instead of waiting for the next re-check; on `lost`, narrowed `locate`. Async in `Follower` (synchronous today): one transcription at a time, abort on stop.
- M5-T6 CSP: `'wasm-unsafe-eval'`, `env.useWasmCache = false` (avoid blob: scripts), self-host pinned model files + ort WASM (no huggingface.co in connect-src), lazy `import()`, keep out of Workbox precache. GitHub Pages has no COOP/COEP → 1 thread (~2× slower).
- Lemmatizer bug: "changed" → "chang"; fix with failing test first. Review uses the surface form as lemma (switch to `isLikelyUnknown` + `lexemeMap`). Gaps: false friends surface-only; tense patterns miss "I'd finished", "would've".
- Project agents only load when the session starts in the repo; otherwise run their prompt via general-purpose.
