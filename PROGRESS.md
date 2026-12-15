# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M1 (M0 done, see docs/CHANGELOG-MILESTONES.md)
- Next task: M1-T1 (SRT/VTT parser)
- Branch: —

## Last session (max 5 bullets)
- M0-T1: pnpm monorepo, TS 7.0.2 strict, Biome 2.6 (`preset`), Vitest 5.1, Playwright 1.66 config.
- Project renamed CineLingo → Lumiglot; repo inakilasa/lumiglot; protection/security set via `gh api`.
- Security-review workflow skips (green) when ANTHROPIC_API_KEY is absent.

## Blockers (needs human)
- —

## Decisions taken (link ADR)
- ADR-0001 stack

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
