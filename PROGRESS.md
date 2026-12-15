# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M2 (M0, M1 done, see docs/CHANGELOG-MILESTONES.md)
- Next task: M2-T4b relay, then T5, T6, T7, T8
- Branch: —

## Last session (max 5 bullets)
- M0 done (PRs #1,#5–#8); demo live at https://inakilasa.github.io/lumiglot/.
- M1-T1: `parseSubtitles`/`serializeSrt`/`serializeVtt` in packages/subtitles; `Cue` type in core.
- M1-T2: `TimeMap` (offset/fps/two-point drift) + O(log n) cue lookup in packages/subtitles/src/timing.ts.
- M1-T3: `alignTracks` (offset estimate + banded DP); 100% on 3 synthetic fixture pairs — validate on real tracks later.
- M1-T4: Dexie storage in core (`openDb`, `exportBackup`, `importBackup`, zod schemas).
- M2-T3: TMDB catalog provider (search/details/episodes), `CatalogProvider.episodes`, error code `invalid-request`.
- M2-T2: provider interfaces + `createProviderContext` (HTTPS allowlist, timeout, size cap, limiter) in core; `_template` plugin; docs/PROVIDERS.md.

## Blockers (needs human)

## Decisions taken (link ADR)
- ADR-0001 stack
- ADR-0002 subtitle API access: TMDB direct, OpenSubtitles via project relay (Cloudflare Worker, no keys/logs)

## Human to-do (skipped, later tasks continue)
- Optional: rotate the TMDB token later (it was pasted in a chat).

## Notes for next session (max 5 bullets)
- `pnpm deps` = dependency-cruiser (rules in `.dependency-cruiser.cjs`, fixture test in tests/).
- depcruise gets its own TypeScript 6.0.3 (pnpm `packageExtensions`): it can't parse with TS 7.0; drop when it supports TS 7.1+.
- Install scripts: pnpm 12 blocks dependency build scripts by default; `pnpm audit` clean on 2026-12-15.
- Biome ignores `*.md` and `.claude/**` (docs/agent infra not reformatted).
- `.nvmrc` = 26 (dev/CI), `engines` floor >=22.
- Actions pinned to SHAs (Dependabot groups updates); `tests/workflows.test.ts` fails on unpinned `uses:`.
- e2e locally: host lacks Chromium libs (no sudo) → run in `mcr.microsoft.com/playwright:v1.66.0-noble` with `--network host`.
- M0-T5 "Lighthouse PWA check" = Chrome CDP `Page.getInstallabilityErrors` (Lighthouse dropped PWA category). Locale not persisted yet → settings store later.
- M0-T4 done by agent via `gh api`; ANTHROPIC_API_KEY secret is optional (human).
