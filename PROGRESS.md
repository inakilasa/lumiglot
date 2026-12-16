# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M5 (M0–M4 done except M3-T8 HUMAN; see docs/CHANGELOG-MILESTONES.md)
- Next task: M5-T3 (SyncEngine.locate)
- Branch: m5/t2-whisper-on-device-spike (PR open)

## Last session (max 5 bullets)
- M5-T2 spike → ADR-0004 (provisional): transformers.js 4.3.2 + `Xenova/whisper-tiny` multilingual, encoder fp32 + decoder q8 (66 MB), WebGPU else WASM, 8 s windows. Never quantise the encoder (q8 enc: WER 0.23 clean / 1.36 noisy).
- `@lumiglot/sync`: `matchTranscript` / `transcriptWords` / `wordOverlap` (folded words, length-weighted LCS, typo only in ≥ 5-letter words, abstains < 3 distinct words, score < 0.5 or margin < 0.2). 0 wrong confirmations in ~320 judged windows.
- Harness `scripts/asr-spike` (own lockfile, NOT in the workspace; overrides drop onnxruntime-node + sharp/LGPL libvips). Test film from LibriSpeech dummy (CC BY 4.0) built at run time, never committed.
- Desktop Chromium WASM: tiny 8 s window ~1.3 s (4 threads) / ~2.4 s (1 thread), warm load 0.7 s; base fp32 enc 139 MB, ~2.2 s, better in noise (confirm 90 % vs 70 %). WebGPU works via SwiftShader (correct output) but speed unmeasurable here; q4 decoder = 122 MB.

## Blockers (needs human)

## Decisions taken (link ADR)
- ADR-0001 stack
- ADR-0002 subtitle API access: TMDB direct, OpenSubtitles via project relay (Cloudflare Worker, no keys/logs)
- ADR-0003 sync: VAD + envelope alignment; lock rule 20 s + margin ≥ 0.05, else listen longer, else ASR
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
- M5-T3: ASR chooses between distant envelope peaks (tested > 30 s apart; ties of nearby starts abstain via `minMargin`); near offsets come from the envelope. Abstain ≠ mismatch: keep listening.
- M5-T6 CSP: `'wasm-unsafe-eval'`, `env.useWasmCache = false` (avoid blob: scripts), self-host pinned model files + ort WASM (no huggingface.co in connect-src), lazy `import()`, keep out of Workbox precache. GitHub Pages has no COOP/COEP → 1 thread (~2× slower).
- M5-T3 must not trust a 10 s envelope re-check alone (±30 s local: 1–2 wrong locks per 20 pass the gate) → consistency with current lock or ASR.
- Lemmatizer bug: "changed" → "chang"; fix with failing test first. Review uses the surface form as lemma (switch to `isLikelyUnknown` + `lexemeMap`). Gaps: false friends surface-only; tense patterns miss "I'd finished", "would've".
- Project agents only load when the session starts in the repo; otherwise run their prompt via general-purpose.
