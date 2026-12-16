# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M4 (M0–M3 done except M3-T8 HUMAN; see docs/CHANGELOG-MILESTONES.md)
- Next task: M4-T4 (known-word model) or M4-T6 (FSRS review), unblocked
- Branch: m4/t3-priority-categories (PR open)

## Last session (max 5 bullets)
- M4-T3: `pack.findPriorities(tokens, nativeLang)` returns spans for phrasal-verb, idiom (from MWEs), irregular-verb, slang, false-friend (en→es only), tense-pattern (present/past perfect, conditional/modal perfect, used to).
- Lists hand-written in en/priority-list.ts; no external data. Profile toggles reuse existing `priorities: string[]` (no schema change): `enabledCategories` (empty = all on, "none" sentinel = all off), `togglePriority`, `keepEnabled`.
- Not shown in the PWA yet (no UI toggle/highlight task done).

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
- Known gaps: false friends match surface forms only (no "realized"); tense patterns miss "I'd finished", "would've" and questions ("Have you seen").
- Lemmatizer bug: "changed" → "chang"; fix with failing test first.
- CEFR_RANK_CUTOFF was tuned on word forms; lemma ranks are lower → may need re-tune.
- depcruise uses its own TypeScript 6.0.3 until it supports TS 7.1+.
- Project agents only load when the session starts in the repo; otherwise run their prompt via general-purpose.
