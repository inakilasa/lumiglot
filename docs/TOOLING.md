# Claude Code tooling for this repo

## Installed in the repo (shared via git)
| What | Why | Cost control |
|---|---|---|
| `CLAUDE.md` (root, < 60 lines) + per-folder `CLAUDE.md` | Rules load only where they apply | Root file costs tokens every turn: keep it short |
| Skills: `next-task`, `add-subtitle-provider`, `add-language-pack` | Procedures load only when used | Body not in context until invoked |
| Subagents: `code-reviewer`, `security-auditor`, `researcher` | Fresh-eyes review, isolated research | Only their summary returns to main context |
| Hooks: format/lint edited file; Stop = `verify:fast` | Deterministic quality, Claude can't "finish" red | Output capped (30/60 lines) |
| Permissions (allow/ask/deny) | Safe autonomy, blocks secrets/force-push/curl/publish | Fewer permission prompts |
| MCP `context7` | Up-to-date library docs instead of guessing | On demand only |
| MCP `playwright` | Visually verify PWA at 360/1024 px, run e2e | Use only on UI tasks |

## Install once on your machine (user scope)
Run `/plugin` → Discover (official Anthropic marketplace) and install:
- `security-guidance` — warns on insecure patterns while editing.
- `pr-review-toolkit` — extra review agents before PRs.
- `commit-commands` — clean conventional commits/PRs.
- TypeScript LSP plugin — jump to symbols instead of reading whole files (big token saver). Check exact name in Discover.
- `claude-code-setup` — run once ("recommend automations for this project"), then uninstall if you don't need it.
Optional: `feature-dev` for larger milestones (M5, M7).

GitHub: run `/install-github-app` in Claude Code for @claude on issues/PRs (maintainers only, see `.github/workflows/claude.yml`).

## Deliberately NOT installed
- Filesystem / git / fetch MCPs → Claude Code already has these built in.
- GitHub MCP → `gh` CLI does the same with less context. Add the read-only GitHub MCP later only if needed.
- Sequential-thinking, Sentry, DB MCPs → no value for a local-first app without backend/telemetry.
Rule: fewer servers = fewer wrong tool choices and less context.

## Token budget habits
- Implementation on Sonnet, medium effort. Opus only for tasks tagged `opus` in ROADMAP (architecture, sync, NLP, security hardening).
- One task per session; `/clear` between tasks (autopilot does this by starting fresh sessions).
- If two fixes for the same error fail: `/rewind` or new session, don't keep piling attempts in context.
- Check `/context` and `/usage` weekly; trim whatever grows.
- PROGRESS.md is the memory between sessions — short and overwritten.
- Keep files small: Claude reads less to change more.

## Running autonomously
1. `git worktree add ../lumiglot-auto main` and work there (or a devcontainer). Turn on `/sandbox` if available.
2. `./scripts/autopilot.sh 5` → up to 5 tasks, one fresh session each, stops on blockers or milestone end.
3. You review PRs, merge, clear `MILESTONE_DONE` from PROGRESS.md, continue.
4. Pin `@playwright/mcp` to the version you tested (supply chain).
