# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M0
- Next task: M0-T3 (CI hardening) — then T5, T6 (T4 HUMAN, mostly done by agent)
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
- Biome ignores `*.md` and `.claude/**` (docs/agent infra not reformatted).
- `.nvmrc` = 26 (dev/CI), `engines` floor >=22.
- M0-T3 todo: pin SHAs, claude.yml least-privilege + persist-credentials:false, `onlyBuiltDependencies`, `pnpm audit`.
- `e2e` uses `--pass-with-no-tests`; `e2e/` dir created in M0-T5.
