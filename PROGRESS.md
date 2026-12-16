# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M4 (M0–M3 done except M3-T8 HUMAN; see docs/CHANGELOG-MILESTONES.md)
- Next task: M4-T1b (LanguagePack interface + English pack)
- Branch: m4/t1a-en-tokenizer-lemmatizer (PR open)

## Last session (max 5 bullets)
- M4-T1 split in ROADMAP into T1a (tokenizer + lemmatizer), T1b (LanguagePack + English pack), T1c (PWA level hint by lemma). M4-T2 now depends on T1b.
- Lemmatizer choice (researcher): own rule-based, no dependency. wink-eng-lite-web-model has WordNet-derived data (licence not on our list) and ~1 MB gz; compromise ~150 KB gz and needs POS tagging.
- M4-T1a: nlp `tokenizeEn` (Token: text/normal/index), `lemmatizeEn(word, isKnown)` in packages/nlp/src/en (irregular.ts hand-written lists + KEEP + COMPARABLE adjectives; suffix rules accepted only if the guess is a known word ≥ 3 letters). Fixture 240 pairs, 1 miss ("changing"→"chang", a name in the list).
- Security fix from audit: one clitic layer only + words > 64 chars not lemmatised (crafted `x’s’s…` overflowed the stack).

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
- T1b: `frequencyRank(lemma)` should be the best rank among the lemma's forms (build a lemma→rank map once from the list with `lemmatizeEn`); pass `list.has` as `isKnown`.
- Lemmatizer: no POS, slang (gonna/wanna) kept as is for T3; possessive host taken as written ("James's" → "james").
- depcruise uses its own TypeScript 6.0.3 (pnpm `packageExtensions`) until it supports TS 7.1+.
- e2e locally: run in `mcr.microsoft.com/playwright:v1.66.0-noble` with `--network host`; afterwards chown back and `pnpm install` on the host.
- Project agents (researcher, code-reviewer, security-auditor) only load when the session starts in the repo; otherwise run their .claude/agents/*.md prompt via general-purpose.
