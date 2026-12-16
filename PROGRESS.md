# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M4 (M0–M3 done except M3-T8 HUMAN; see docs/CHANGELOG-MILESTONES.md)
- Next task: M4-T2 (MWEs) or M4-T3/T4, all unblocked
- Branch: m4/t1c-level-hint-by-lemma (PR open)

## Last session (max 5 bullets)
- M4-T1c: `isAboveLevelByLemma(word, pack, level)` in packages/nlp/src/level.ts (lemma rank, clitic stem fallback, capitalised-word skip kept).
- PlayerScreen builds `englishPack(frequency)` (memoised) and uses it for highlighting; e2e unchanged and green.

## Blockers (needs human)

## Decisions taken (link ADR)
- ADR-0001 stack
- ADR-0002 subtitle API access: TMDB direct, OpenSubtitles via project relay (Cloudflare Worker, no keys/logs)
- data/en frequency list: FrequencyWords (CC BY-SA 4.0, kept separate from MIT code), approved by maintainer 2026-12-16
- English lemmatizer: own rule-based, no dependency (2026-12-16, see ROADMAP M4-T1)

## Human to-do (skipped, later tasks continue)
- M3-T8 release v0.1: try the demo with a real film (sync drift, highlighting, saving), record the GIF (phone next to TV) as docs/screenshots/demo.gif, then tag v0.1.0.
- At the end of development: rotate the TMDB token and OpenSubtitles API key (pasted in chat).

## Notes for next session (max 5 bullets)
- CEFR_RANK_CUTOFF was tuned on word forms; lemma ranks are lower, so highlighting is slightly less aggressive → may need a re-tune.
- T2: consider narrowing `Mwe.category` to phrasal-verb | idiom | slang (reviewer nit).
- Lemmatizer: no POS, slang kept as is for T3; 2-letter guesses rejected ("going" stays "going").
- depcruise uses its own TypeScript 6.0.3 (pnpm `packageExtensions`) until it supports TS 7.1+.
- Project agents only load when the session starts in the repo; otherwise run their .claude/agents/*.md prompt via general-purpose.
