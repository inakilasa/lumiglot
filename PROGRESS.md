# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M4 (M0–M3 done except M3-T8 HUMAN; see docs/CHANGELOG-MILESTONES.md)
- Next task: M4-T9 (see docs/ROADMAP.md)
- Branch: m4/t8-difficulty-index (PR open)

## Last session (max 5 bullets)
- M4-T8: `trackDifficulty(cues, pack, isUnknown)` in packages/nlp/src/difficulty.ts → unknown ratio, words/min, slang density, label easy/medium/hard/veryHard (ratio bands 5/10/18%, +1 step for >=170 wpm or >=3% slang; undefined under 30 words).
- Player shows `DifficultyBadge` (en/es strings) using the same `isHard` test as highlighting, so it follows the CEFR level picker. Not shown at track choice: tracks are only downloaded after picking.
- Thresholds are first guesses; tune with real films. Reviewed; local e2e 11/11.

## Blockers (needs human)
- MILESTONE_DONE: M4 (maintainer review before M5)

## Decisions taken (link ADR)
- ADR-0001 stack
- ADR-0002 subtitle API access: TMDB direct, OpenSubtitles via project relay (Cloudflare Worker, no keys/logs)
- data/en frequency list: FrequencyWords (CC BY-SA 4.0, kept separate from MIT code), approved by maintainer 2026-12-16
- English lemmatizer: own rule-based, no dependency (2026-12-16, see ROADMAP M4-T1)
- MWE lists: hand-written in code, not in data/ (2026-12-16, M4-T2)

## Human to-do (skipped, later tasks continue)
- M3-T8 release v0.1: try the demo with a real film (sync drift, highlighting, saving), record the GIF (phone next to TV) as docs/screenshots/demo.gif, then tag v0.1.0.
- Import an exported `.apkg` into real Anki (desktop or AnkiDroid) and report if it fails (M4-T7b, only tested with SQLite/unzip).
- At the end of development: rotate the TMDB token and OpenSubtitles API key (pasted in chat).

## Notes for next session (max 5 bullets)
- Review uses the surface form as lemma (not lemmatised); a failed card is not re-shown in the same sitting. Player should switch to `isLikelyUnknown` with `lexemeMap` + `pack.frequencyRank`.
- Known gaps: false friends match surface forms only; tense patterns miss "I'd finished", "would've", questions.
- Lemmatizer bug: "changed" → "chang"; fix with failing test first.
- CEFR_RANK_CUTOFF was tuned on word forms; lemma ranks are lower → may need re-tune.
- Project agents only load when the session starts in the repo; otherwise run their prompt via general-purpose.
