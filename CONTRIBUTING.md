# Contributing

Thanks! This project is built to be easy to contribute to.

## Setup
```bash
pnpm install
pnpm dev:pwa      # app at localhost
pnpm verify       # must pass before opening a PR
```

## Where to start
| You want to… | Go to | Guide |
|---|---|---|
| Add a language | `packages/nlp/languages/<iso>` + `data/<iso>` | `.claude/skills/add-language-pack/SKILL.md` |
| Add a subtitle source | `packages/providers/<name>` | `.claude/skills/add-subtitle-provider/SKILL.md` |
| Add a streaming site (extension) | `apps/extension/src/services/<site>.ts` | `apps/extension/CLAUDE.md` |
| Translate the UI | `apps/pwa/src/i18n/<lang>.json` | copy `en.json` |

(The guides in `.claude/` are plain Markdown and work for humans and AI agents alike.)

## Rules of thumb
- One PR = one thing. Small PRs get merged fast.
- TypeScript strict, tests for logic, `pnpm verify` green.
- Treat subtitle text, API responses and LLM output as untrusted: render as text.
- New dependency? Explain why in the PR (size, license, maintenance).
- Conventional commits (`feat:`, `fix:`, `docs:`…).
- Data files must have an open license and a `SOURCE.md`.

## AI-assisted contributions
Welcome. You are responsible for what you submit: read it, test it, keep it small.

## Code of conduct
We follow the [Contributor Covenant](https://www.contributor-covenant.org/) v2.1.
