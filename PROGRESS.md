# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M0
- Next task: M0-T2 (dependency-cruiser) — then T3, T5, T6 (T4 HUMAN, mostly done by agent)
- Branch: —

## Last session (max 5 bullets)
- M0-T1: pnpm monorepo, TS 7.0.2 strict, Biome 2.6 (`preset`), Vitest 5.1, Playwright 1.66 config.
- Repo inakilasa/lumiglot created; protection/security settings applied via `gh api`.

## Blockers (needs human)
- —

## Decisions taken (link ADR)
- ADR-0001 stack

## Notes for next session (max 5 bullets)
- `verify` still lacks dependency rules → add `deps` script in M0-T2.
- Biome ignores `*.md` and `.claude/**` (docs/agent infra not reformatted).
- `.nvmrc` = 26 (dev/CI), `engines` floor >=22.
- `e2e` uses `--pass-with-no-tests`; `e2e/` dir created in M0-T5.
