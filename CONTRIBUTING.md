# Contributing

Thanks! This project is built to be easy to contribute to. If you have never seen the repo, pick one page below and follow it from start to pull request.

## Where to start
| You want to… | Follow this page |
|---|---|
| Translate the app | [docs/contributing/interface-language.md](docs/contributing/interface-language.md) |
| Add a subtitle or catalog source | [docs/contributing/subtitle-provider.md](docs/contributing/subtitle-provider.md) |
| Add a language to learn | [docs/contributing/language-pack.md](docs/contributing/language-pack.md) |
| Add a site to the browser extension | [docs/contributing/extension-site.md](docs/contributing/extension-site.md) |
| Something else (bug, test, docs) | the set-up below, then open an issue first |

Read [the rules that get a PR refused](docs/contributing/rules.md) (licences, refused services, no DRM, permissions, secrets) before you write code. The index of all guides is [docs/contributing/](docs/contributing/README.md).

## Setup
```bash
pnpm install
pnpm dev:pwa      # app at localhost
pnpm verify       # must pass before opening a PR
```
Node 22 or newer. `pnpm verify` runs type check, lint, unit tests, dependency rules and the Markdown link check.

## Rules of thumb
- One PR = one thing. Small PRs get merged fast.
- TypeScript strict, tests for logic, `pnpm verify` green.
- Treat subtitle text, API responses and LLM output as untrusted: render as text.
- New dependency? Explain why in the PR (size, license, maintenance).
- Conventional commits (`feat:`, `fix:`, `docs:`…).
- Data files must have an open license and a `SOURCE.md`.

## AI-assisted contributions
Welcome. You are responsible for what you submit: read it, test it, keep it small. The guides in `docs/contributing/` are plain Markdown and work for people and for AI assistants alike; `.claude/skills/` only points to them.

## Code of conduct
We follow the [Contributor Covenant](https://www.contributor-covenant.org/) v2.1.
