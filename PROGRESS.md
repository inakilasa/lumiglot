# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M5 (M0–M4 done except M3-T8 HUMAN; see docs/CHANGELOG-MILESTONES.md)
- Next task: M5-T4 (periodic verify + drift + pause detection)
- Branch: m5/t3b-sync-engine-locate (PR open)

## Last session (max 5 bullets)
- `SyncEngine.locate(cues, { language, budgetMs, signal })` in packages/sync: injected `AudioSource` (16 kHz chunks, async iterable, released on `signal`) and `Transcriber`; streaming VAD into bounded `TailBuffer`s (45 s of frames, 12 s of PCM), `decideLock` checkpoints in `Listener`, ASR concurrent with listening (8 s then 12 s windows); result = film time now + `via` + confidence.
- Fake transcribers showed `matchTranscript` alone confirms wrong peaks on the synthetic film (tiny vocabulary). Added 3 safeguards (ADR-0004 "Engine safeguards"): 24 far-away decoys, persistent peaks only, weak picks (< 0.8) must repeat. Bench: 0 wrong in 840 forced-ASR trials incl. hold-outs; perfect 120/120 at 45 s, degraded 117/120 at 55 s.
- Cancel rejects with AbortError and aborts mic + transcriber; budget is a timer (stalled mic, hung ASR); abort wins over a simultaneous lock.
- Test helpers in `@lumiglot/sync/testing`: `fakeAudioSource`, `fakeTranscriber`, `FakeClock`, `engine-trials.ts` (trials + `runEngineBench`).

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
- M5-T4: reuse `Listener`/`TailBuffer`/`answerAsr` for re-checks; a local re-check must agree with the current lock (small drift) or be confirmed by ASR. The engine safeguards' false-reject rate on real Whisper output is unknown: log it in the device run.
- M5-T4 must not trust a 10 s envelope re-check alone (±30 s local: 1–2 wrong locks per 20 pass the gate) → consistency with current lock or ASR.
- M5-T6 CSP: `'wasm-unsafe-eval'`, `env.useWasmCache = false` (avoid blob: scripts), self-host pinned model files + ort WASM (no huggingface.co in connect-src), lazy `import()`, keep out of Workbox precache. GitHub Pages has no COOP/COEP → 1 thread (~2× slower).
- Lemmatizer bug: "changed" → "chang"; fix with failing test first. Review uses the surface form as lemma (switch to `isLikelyUnknown` + `lexemeMap`). Gaps: false friends surface-only; tense patterns miss "I'd finished", "would've".
- Project agents only load when the session starts in the repo; otherwise run their prompt via general-purpose.
