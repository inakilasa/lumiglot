# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M3 (M0–M2 done, see docs/CHANGELOG-MILESTONES.md)
- Next task: M3-T8 is HUMAN (release v0.1: tag, record GIF) → M4-T1 (English language pack)
- Branch: —

## Last session (max 5 bullets)
- M3-T7: e2e/happy-path.spec.ts (film → OpenSubtitles track → sync → save word → Saved), shared e2e/helpers.ts; README "Try it" + demo placeholder (docs/screenshots/demo-placeholder.svg).
- M3-T6: display prefs in player (`DisplayPrefs.tsx`): subtitle size (profile.display.fontScale → CSS var), highlight on/off, previous line on/off (new optional schema fields, absent = on).
- M3-T5: save word/phrase with line, title, time (core saved-item.ts: newSavedItem + fingerprint → id `lang:sha256`); tap 2nd word = phrase (nlp selectionText); WordPanel; "Saved" screen (apps/pwa/src/saved) with remove.
- M3-T4: `data/en/frequency-25k.txt` (FrequencyWords/OpenSubtitles 2018, CC BY-SA 4.0, maintainer OK 2026-12-16; build script scripts/build-en-frequency.mjs); nlp `isAboveLevel` + CEFR rank cutoffs (capitalised = names, skipped); level picker in player saved in profile `me` (apps/pwa/src/data/profile.ts); lazy chunk; attribution in Settings. Level picker only shows for English tracks (only list bundled); a Settings/profile screen can come with T6.
- M3-T3: subtitle view (player/SubtitleView + CueLine): previous line dimmed + large current line, words via `segmentLine` (nlp, Intl.Segmenter) as buttons; tap freezes lines + dictionary placeholder, clock keeps running.

## Blockers (needs human)

## Decisions taken (link ADR)
- ADR-0001 stack
- ADR-0002 subtitle API access: TMDB direct, OpenSubtitles via project relay (Cloudflare Worker, no keys/logs)
- data/en frequency list: FrequencyWords (CC BY-SA 4.0, kept separate from MIT code), approved by maintainer 2026-12-16

## Human to-do (skipped, later tasks continue)
- M3-T8 release v0.1: try the demo with a real film (sync drift, highlighting, saving), record the GIF (phone next to TV) as docs/screenshots/demo.gif, then tag v0.1.0.
- At the end of development: rotate the TMDB token and OpenSubtitles API key (pasted in chat).

## Notes for next session (max 5 bullets)
- depcruise uses its own TypeScript 6.0.3 (pnpm `packageExtensions`) until it supports TS 7.1+.
- `pnpm audit`: 4 moderate in glob/minimatch via vite-plugin-pwa>workbox-build (build-time, pre-existing).
- Actions pinned to SHAs (`tests/workflows.test.ts`); Biome ignores `*.md` and `.claude/**`.
- e2e locally: run in `mcr.microsoft.com/playwright:v1.66.0-noble` with `--network host`; afterwards chown the repo back via the same image and run `pnpm install` on the host (the container recreates node_modules).
- Relay: real search + download confirmed with the maintainer's key (2026-12-16).
