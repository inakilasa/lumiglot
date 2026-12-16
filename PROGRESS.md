# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M4 (M0–M3 done except M3-T8 HUMAN; see docs/CHANGELOG-MILESTONES.md)
- Next task: M4-T3 (priority categories) or M4-T4 (known-word model), both unblocked
- Branch: m4/t2-multi-word-expressions (PR open)

## Last session (max 5 bullets)
- M4-T2: `englishPack.findMwes` finds phrasal verbs (separable, gap ≤ 3 words), idioms (possessive/reflexive slots) and collocations (optional determiner) by lemma; longest wins on overlap.
- Lists hand-written in packages/nlp/src/en/mwe-list.ts (own work, MIT, no external data). Matcher in en/mwe.ts.
- 100-sentence hand-written fixture: recall 103/104 (target ≥ 85%); negatives + punctuation/contraction cases tested.
- `Mwe.category` is now `MweCategory` (phrasal-verb | idiom | collocation); `Token.afterPunctuation` added so expressions don't span "Wait. Look up" (idioms may).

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
- Lemmatizer bug: "changed" → "chang" (a name in the frequency list beats "change"); the only fixture miss. Fix by preferring the "-e" base when both are known, with a failing test first.
- MWEs are not shown in the PWA yet; T3 maps phrasal-verb/idiom to priority categories (collocation has none).
- CEFR_RANK_CUTOFF was tuned on word forms; lemma ranks are lower → may need a re-tune.
- depcruise uses its own TypeScript 6.0.3 (pnpm `packageExtensions`) until it supports TS 7.1+.
- Project agents only load when the session starts in the repo; otherwise run their .claude/agents/*.md prompt via general-purpose.
