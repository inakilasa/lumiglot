# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M5 (M0–M4 done except M3-T8 HUMAN; see docs/CHANGELOG-MILESTONES.md)
- Next task: M5-T3b (SyncEngine.locate: orchestration + ASR confirm)
- Branch: m5/t3a-envelope-lock-policy (PR open)

## Last session (max 5 bullets)
- M5-T3 split in ROADMAP into T3a (done) and T3b, with "done when" criteria.
- `envelopeCandidates`: top-N refined local peaks of the coarse pass, > `distanceMs` apart; first = `alignEnvelope`'s answer (shares `coarsePass`/`refine`; refine now reads only the needed track span). `topPeaks` in correlate.ts.
- `decideLock` / `nextCheckpointMs` / `alignWindowMs` (lock-policy.ts): listen 30 → 45 s, then slide 45 s every 10 s; lock on margin ≥ 0.05, else at ≥ 45 s `confirm` with ≤ 4 candidates > 15 s apart.
- Finding: 20 s locks are unsafe under repeated checks (wrong lock passed the gate at margin 0.108) → ADR-0003 rule 4 revised to 30 s. Policy bench (`testing/lock-bench.ts`): 0 wrong in 180 trials, median lock 30 s, ~0.1 s error; forced-ASR recall 120/120 (truth first).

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
- M5-T3b: feed `decideLock` from streaming `SpeechDetector` (keep raw VAD frames ≤ 45 s + a little; smooth the window before `envelopeCandidates`); on `confirm`, transcribe 8 s (then 12 s) and `matchTranscript` over the candidate starts shifted to the ASR window; abstain ≠ mismatch. Candidate `mediaStartMs` is the start of the aligned window (heard − alignWindowMs).
- M5-T4 must not trust a 10 s envelope re-check alone (±30 s local: 1–2 wrong locks per 20 pass the gate) → consistency with current lock or ASR.
- M5-T6 CSP: `'wasm-unsafe-eval'`, `env.useWasmCache = false` (avoid blob: scripts), self-host pinned model files + ort WASM (no huggingface.co in connect-src), lazy `import()`, keep out of Workbox precache. GitHub Pages has no COOP/COEP → 1 thread (~2× slower).
- Lemmatizer bug: "changed" → "chang"; fix with failing test first. Review uses the surface form as lemma (switch to `isLikelyUnknown` + `lexemeMap`). Gaps: false friends surface-only; tense patterns miss "I'd finished", "would've".
- Project agents only load when the session starts in the repo; otherwise run their prompt via general-purpose.
