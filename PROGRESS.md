# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M4 (M0–M3 done except M3-T8 HUMAN; see docs/CHANGELOG-MILESTONES.md)
- Next task: M4-T7 (Anki export), unblocked
- Branch: m4/t6-fsrs-review (PR open)

## Last session (max 5 bullets)
- M4-T6: `packages/srs` wraps ts-fsrs 6.0.1 (MIT): `newCard`, `reviewCard`, `isDue`. `cardSchema.learningSteps` added (optional, backward compatible).
- PWA "Review" screen (`apps/pwa/src/review/`): up to 20 due saved items, line with the word hidden, reveal, grade Again/Hard/Good/Easy; cards saved in `cards`, words feed `{kind:"review"}` evidence to lexemes.
- i18n en/es; happy-path e2e extended with a review step.

## Blockers (needs human)

## Decisions taken (link ADR)
- ADR-0001 stack
- ADR-0002 subtitle API access: TMDB direct, OpenSubtitles via project relay (Cloudflare Worker, no keys/logs)
- data/en frequency list: FrequencyWords (CC BY-SA 4.0, kept separate from MIT code), approved by maintainer 2026-12-16
- English lemmatizer: own rule-based, no dependency (2026-12-16, see ROADMAP M4-T1)
- MWE lists: hand-written in code, not in data/ (2026-12-16, M4-T2)

## Human to-do (skipped, later tasks continue)
- M3-T8 release v0.1: try the demo with a real film (sync drift, highlighting, saving), record the GIF (phone next to TV) as docs/screenshots/demo.gif, then tag v0.1.0.
- At the end of development: rotate the TMDB token and OpenSubtitles API key (pasted in chat).

## Notes for next session (max 5 bullets)
- Review uses the surface form as lemma (not lemmatised); a failed card is not re-shown in the same sitting. Player should switch to `isLikelyUnknown` with `lexemeMap` + `pack.frequencyRank`.
- Known gaps: false friends match surface forms only; tense patterns miss "I'd finished", "would've", questions.
- Lemmatizer bug: "changed" → "chang"; fix with failing test first.
- CEFR_RANK_CUTOFF was tuned on word forms; lemma ranks are lower → may need re-tune.
- Project agents only load when the session starts in the repo; otherwise run their prompt via general-purpose.
