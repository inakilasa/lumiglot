# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M4 (M0–M3 done except M3-T8 HUMAN; see docs/CHANGELOG-MILESTONES.md)
- Next task: M4-T1c (PWA level hint by lemma) or M4-T2 (MWEs), both unblocked by T1b
- Branch: m4/t1b-language-pack (PR open)

## Last session (max 5 bullets)
- M4-T1b: nlp `LanguagePack`, `Mwe` (token range start/end-exclusive + canonical + category), `PriorityCategory` / `PRIORITY_CATEGORIES` in packages/nlp/src/pack.ts.
- `englishPack(list)` in packages/nlp/src/en/pack.ts: `lemma(token)` lemmatizes `token.normal` with `list.has` as dictionary; `frequencyRank(lemma)` = best rank among forms (lemma→rank map built lazily on first call, list walked most frequent first; "is" ranks "be").
- `findMwes` returns `[]` (M4-T2); `categories` = all six priority categories.
- ARCHITECTURE + nlp README updated.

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
- T1c: highlight by `pack.frequencyRank(pack.lemma(token))` vs `CEFR_RANK_CUTOFF`; keep capitalised-word skip from `isAboveLevel`; cutoffs were tuned on word forms (lemma ranks are lower → may need a re-tune).
- T2: consider narrowing `Mwe.category` to phrasal-verb | idiom | slang (reviewer nit).
- Lemmatizer: no POS, slang kept as is for T3; 2-letter guesses rejected ("going" stays "going").
- depcruise uses its own TypeScript 6.0.3 (pnpm `packageExtensions`) until it supports TS 7.1+.
- Project agents only load when the session starts in the repo; otherwise run their .claude/agents/*.md prompt via general-purpose.
