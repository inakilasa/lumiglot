# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M3 (M0–M2 done, see docs/CHANGELOG-MILESTONES.md)
- Next task: M3-T1 (search → title → episode → track flow)
- Branch: —

## Last session (max 5 bullets)
- M2-T8: Settings screen (keys in separate IndexedDB `lumiglot-keys`, test/remove, OpenSubtitles login → token), CSP allows TMDB + relay.
- M2-T7: `rankCandidates` / `rerankWithRuntime` / `runtimeFit` in core (track-picker.ts).
- M2-T6: `readSubtitleUpload` (type/size check, BOM/UTF-8/Windows-1252, language from filename).
- M2-T5: OpenSubtitles provider via relay (search/download/login); `ctx.getOptionalSecret`. Not yet tried with a real key.
- M2-T4b: `apps/relay` Worker (OpenSubtitles relay, no keys/logs); build `pnpm --filter @lumiglot/relay build`, deploy `cf deploy` in apps/relay.

## Blockers (needs human)

## Decisions taken (link ADR)
- ADR-0001 stack
- ADR-0002 subtitle API access: TMDB direct, OpenSubtitles via project relay (Cloudflare Worker, no keys/logs)

## Human to-do (skipped, later tasks continue)
- Optional: rotate the TMDB token later (it was pasted in a chat).
- OpenSubtitles download/login not yet tried with a real key. Try Settings on the demo with real TMDB/OpenSubtitles keys ("Probar" buttons); report anything odd.

## Notes for next session (max 5 bullets)
- depcruise uses its own TypeScript 6.0.3 (pnpm `packageExtensions`) until it supports TS 7.1+.
- `pnpm audit`: 4 moderate in glob/minimatch via vite-plugin-pwa>workbox-build (build-time, pre-existing).
- Actions pinned to SHAs (`tests/workflows.test.ts`); Biome ignores `*.md` and `.claude/**`.
- e2e locally: run in `mcr.microsoft.com/playwright:v1.66.0-noble` with `--network host`; afterwards chown the repo back via the same image (it writes root-owned node_modules).
- Relay: OpenSubtitles download links may redirect (handled, ≤2 hops); verify with a real key in M2-T5.
