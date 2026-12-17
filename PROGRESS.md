# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M5 (M0–M4 done except M3-T8 HUMAN; see docs/CHANGELOG-MILESTONES.md)
- Next task: M5-T4b (SyncEngine.follow: media clock, re-check cadence, freeze/resume); M5-T4 split 2026-12-17
- Branch: m5/t4a-verify-drift-pause (PR open)

## Last session (max 5 bullets)
- M5-T4 split into T4a (pure checks, done) and T4b (follow loop). ROADMAP has the T4b spec.
- `verifyLock(activity, cues, expectedStartMs)`: aligns the last ≥ 30 s window within ±30 s of the lock (context slid inside the film); `confirmed` + `offsetMs` only if ≤ 1.5 s away AND local margin ≥ 0.2; far peak with margin ≥ 0.05 → `mismatch` (hint only); else `unsure` (short/silent/ambiguous).
- `pauseEvidence(activity, cues, expectedStartMs)`: no speech run ≥ 300 ms since `silentSinceMs` while cues expected ≥ 4 s (after 1.5 s tolerance) → `paused`; `silentSinceMs: null` when the whole window is silent (keep the earlier freeze).
- Bench (ADR-0003 "Periodic verify", `runVerifyBench` / `runPauseBench`): 30 s windows 0 wrong confirms, 0 worse corrections, every ±2.5–20 s seek flagged at the truth; 10 s windows confirmed 5 far-off locks (why min 30 s). Pauses: 0 false in 600 playing windows, never freezes late, detected 85/120 when ≥ 15 s after the pause.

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
- M5-T4b: apply `offsetMs` only past a ~250 ms dead-band and when two checks agree; a `mismatch` never moves the lock alone (ASR or `locate` in a narrowed range); several `unsure` in a row are normal (silent scenes).
- M5-T4b pause: freeze at `silentSinceMs` (keep the first freeze if later checks return null); on resume, verify with a wider forward range (playback resumes at the freeze point unless the user seeked meanwhile). A muted TV looks like a pause.
- M5-T6 CSP: `'wasm-unsafe-eval'`, `env.useWasmCache = false` (avoid blob: scripts), self-host pinned model files + ort WASM (no huggingface.co in connect-src), lazy `import()`, keep out of Workbox precache. GitHub Pages has no COOP/COEP → 1 thread (~2× slower).
- Lemmatizer bug: "changed" → "chang"; fix with failing test first. Review uses the surface form as lemma (switch to `isLikelyUnknown` + `lexemeMap`). Gaps: false friends surface-only; tense patterns miss "I'd finished", "would've".
- Project agents only load when the session starts in the repo; otherwise run their prompt via general-purpose.
