# Lumiglot — agent guide

Local-first PWA + browser extension to learn languages with films/series (second-screen subtitles, level-aware hints, recap modes, spaced review).
Product context: `docs/PRODUCT.md` · Architecture: `docs/ARCHITECTURE.md` · Read them only when the task needs it.

## Commands
- `pnpm install` · `pnpm dev:pwa` · `pnpm dev:ext`
- `pnpm verify` = typecheck + lint + unit tests + dependency rules (must be green before "done")
- `pnpm verify:fast` = same, only affected packages (used by the Stop hook)
- `pnpm test -- <path>` single test file · `pnpm e2e` Playwright

## Layout
- `apps/pwa` UI only (React). `apps/extension` WXT extension. `apps/relay` Cloudflare Worker (ADR-0002). UI code stays thin.
- `packages/core` pure domain logic, no DOM, no network. `packages/subtitles` parse/align.
- `packages/sync` audio→subtitle offset. `packages/nlp` tokens/lemmas/MWEs/level. `packages/srs` FSRS + Anki export.
- `packages/providers/*` catalog & subtitle providers (plugins). `packages/llm` adapters.
- Dependency direction: apps → packages; `core` depends on nothing internal.

## Non-negotiable rules
- TypeScript strict, no `any`, no `@ts-ignore`. Validate every boundary with zod (network, storage, files, LLM output).
- Subtitle text and LLM output are UNTRUSTED: render as text, never as HTML. No `dangerouslySetInnerHTML`, no `eval`.
- No secrets in code or git. API keys are user-supplied at runtime, stored locally only.
- No telemetry. Audio never leaves the device.
- Extension: minimal permissions, never touch DRM, never download streams.
- Files < 300 lines, functions < 50 lines. One module, one responsibility. Names over comments.
- New dependency → justify in PR (size, license MIT/Apache/BSD/ISC, maintenance). Prefer none.
- Bug fix starts with a failing test. Core logic needs unit tests.

## Workflow
- Tasks: `docs/ROADMAP.md`. State/handoff: `PROGRESS.md`. Run the `next-task` skill.
- One task = one branch (`m<N>/<task-id>-slug`) = one PR. Conventional commits.
- Before finishing: `pnpm verify` green, then delegate review to `code-reviewer` (and `security-auditor` if task touches network, storage, extension, LLM or parsing).
- If blocked (missing key, legal doubt, ambiguous spec): write it in PROGRESS.md "Blockers" and stop. Do not guess.

## Token hygiene
- Never read: `node_modules`, `dist`, lockfiles, `data/**` word lists, large fixtures.
- Find symbols with LSP/grep before opening files; read ranges, not whole files.
- Library APIs: ask Context7, don't guess or browse.
- Wide exploration or research → subagent; keep main context for implementation.
