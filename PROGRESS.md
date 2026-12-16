# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M5 (M0–M4 done except M3-T8 HUMAN; see docs/CHANGELOG-MILESTONES.md)
- Next task: M5-T2 (spike: Whisper on device)
- Branch: m5/t1-vad-envelope-spike (PR open)

## Last session (max 5 bullets)
- M5-T1 spike → ADR-0003. `@lumiglot/sync`: streaming energy VAD (`SpeechDetector`, adaptive min floor), `smoothActivity`, `cueActivity`, `alignEnvelope` (coarse 100 ms + fine 20 ms Pearson, `score` + `margin`, `ALIGN_LIMITS`).
- Clips are synthetic + deterministic (no TTS/mic here): 2 h film SRT + 3 Opus clips (quiet / noisy+volume steps / music bed) in packages/sync/fixtures/spike, regenerate with scripts/sync-spike/make-clips.sh.
- Results (whole 2 h film searched): 30 s → 0 wrong locks in 60 trials, median |err| 67–107 ms; 20 s → 2–5 wrong per 20 but none passes `margin ≥ 0.05`; 10 s unusable for blind locate. Cost: VAD 0.025 % of a core, align 30 s vs 2 h ≈ 40 ms (Node = Chromium).
- Browser bench: scripts/sync-spike/bench-browser.mjs in the Playwright docker image (see ADR "How to reproduce").

## Blockers (needs human)

## Decisions taken (link ADR)
- ADR-0001 stack
- ADR-0002 subtitle API access: TMDB direct, OpenSubtitles via project relay (Cloudflare Worker, no keys/logs)
- ADR-0003 sync: VAD + envelope alignment; lock rule 20 s + margin ≥ 0.05, else listen longer, else ASR
- data/en frequency list: FrequencyWords (CC BY-SA 4.0, kept separate from MIT code), approved by maintainer 2026-12-16
- English lemmatizer: own rule-based, no dependency (2026-12-16, see ROADMAP M4-T1)
- MWE lists: hand-written in code, not in data/ (2026-12-16, M4-T2)

## Human to-do (skipped, later tasks continue)
- M3-T8 release v0.1: try the demo with a real film (sync drift, highlighting, saving), record the GIF (phone next to TV) as docs/screenshots/demo.gif, then tag v0.1.0.
- Import an exported `.apkg` into real Anki (desktop or AnkiDroid) and report if it fails (M4-T7b, only tested with SQLite/unzip).
- M5-T1: record 3 real clips with a phone next to a TV (quiet room, noisy room, music scene; 30–60 s each, own film copy, NOT committed if copyrighted) + note the true start time and subtitle file; rerun the bench on them, calibrate the ~+90 ms bias; measure battery over 30 min of listening (mid-range Android + iPhone).
- At the end of development: rotate the TMDB token and OpenSubtitles API key (pasted in chat).

## Notes for next session (max 5 bullets)
- M5-T3 must not trust a 10 s envelope re-check alone (±30 s local: 1–2 wrong locks per 20 pass the gate) → consistency with current lock or ASR.
- Review uses the surface form as lemma; player should switch to `isLikelyUnknown` with `lexemeMap` + `pack.frequencyRank`.
- Lemmatizer bug: "changed" → "chang"; fix with failing test first. CEFR_RANK_CUTOFF may need re-tune on lemma ranks.
- Known gaps: false friends match surface forms only; tense patterns miss "I'd finished", "would've", questions.
- Project agents only load when the session starts in the repo; otherwise run their prompt via general-purpose.
