# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M5 (M0–M4 done except M3-T8 HUMAN; see docs/CHANGELOG-MILESTONES.md)
- Next task: M5-T4c (follow: act on mismatches with ASR / local locate + rate drift); M5-T4b split 2026-12-17
- Branch: m5/t4b-follow-loop (PR open)

## Last session (max 5 bullets)
- `SyncEngine.follow(cues, { lock: { mediaTimeMs, atMs }, onEvent })` → `FollowSession` (`mediaTimeMs()`, `paused`, `done`). Media clock on the heard-audio timeline (`MediaClock`), extrapolated with the injected clock between chunks; abort resolves `stopped`.
- Re-check every 30 s on the last 30 s: offset applied only past 250 ms and when two consecutive confirmed checks agree within 400 ms (mean). Mismatch = `mismatch` event only, drops the pending offset.
- Pause check every 5 s on 20 s, only while the lock is trusted (last re-check confirmed): without the gate a −20 s wrong lock froze the clock further off (23/30 worse than no loop). Freeze at the last speech heard (tracked across windows).
- Resume on ≥ 500 ms speech: at the freeze point if it cut a line (> 1.5 s left), else the next line's start; then wide re-checks (±10 s) that still need two agreeing (one wide check is wrong ~5 % on far locks).
- Bench (ADR-0003 "Follow loop", 300 runs): 0 worse corrections, 0 runs worse than no loop; drift ends at 50–70 ms median; pauses detected 56/60, end median 100–200 ms.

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
- M5-T4c: `FollowEvent.mismatch` carries `suspectedMediaMs` at `heardMs`; confirm with ASR (`answerAsr` with starts = lock vs suspected, decoys as in locate) or a narrowed `locate`; then `MediaClock.resume`/re-anchor. Trust (pause gate) returns only after a confirmed re-check.
- M5-T4c rate drift: 25 vs 23.976 fps = ~1.2 s per 30 s, leaves the ±1.5 s band within a minute: estimate the rate from 2–3 applied offsets (MediaClock is rate 1 today) or shorten the cadence while offsets keep growing.
- M5-T6 CSP: `'wasm-unsafe-eval'`, `env.useWasmCache = false` (avoid blob: scripts), self-host pinned model files + ort WASM (no huggingface.co in connect-src), lazy `import()`, keep out of Workbox precache. GitHub Pages has no COOP/COEP → 1 thread (~2× slower).
- Lemmatizer bug: "changed" → "chang"; fix with failing test first. Review uses the surface form as lemma (switch to `isLikelyUnknown` + `lexemeMap`). Gaps: false friends surface-only; tense patterns miss "I'd finished", "would've".
- Project agents only load when the session starts in the repo; otherwise run their prompt via general-purpose.
