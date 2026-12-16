# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M2 (M0, M1 done, see docs/CHANGELOG-MILESTONES.md)
- Next task: M2-T8 (settings: user keys), last of M2
- Branch: —

## Last session (max 5 bullets)
- M2-T7: `rankCandidates` / `rerankWithRuntime` / `runtimeFit` in core (track-picker.ts).
- M2-T6: `readSubtitleUpload` (type/size check, BOM/UTF-8/Windows-1252, language from filename).
- M2-T5: OpenSubtitles provider via relay (search/download/login); `ctx.getOptionalSecret`. Not yet tried with a real key.
- M2-T4b: `apps/relay` Worker (OpenSubtitles relay, no keys/logs); build `pnpm --filter @lumiglot/relay build`, deploy `cf deploy` in apps/relay.
- M2-T3: TMDB catalog provider (search/details/episodes); `CatalogProvider.episodes`, error code `invalid-request`.

## Blockers (needs human)

## Decisions taken (link ADR)
- ADR-0001 stack
- ADR-0002 subtitle API access: TMDB direct, OpenSubtitles via project relay (Cloudflare Worker, no keys/logs)

## Human to-do (skipped, later tasks continue)
- Optional: rotate the TMDB token later (it was pasted in a chat).

## Notes for next session (max 5 bullets)
- depcruise uses its own TypeScript 6.0.3 (pnpm `packageExtensions`) until it supports TS 7.1+.
- `pnpm audit`: 4 moderate in glob/minimatch via vite-plugin-pwa>workbox-build (build-time, pre-existing).
- Actions pinned to SHAs (`tests/workflows.test.ts`); Biome ignores `*.md` and `.claude/**`.
- e2e locally: run in `mcr.microsoft.com/playwright:v1.66.0-noble` with `--network host` (host lacks Chromium libs).
- Relay: OpenSubtitles download links may redirect (handled, ≤2 hops); verify with a real key in M2-T5.
