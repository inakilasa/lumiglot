# Contributing guides

Pick the page for what you want to add. Each one goes from nothing to a pull request.

| You want to add… | Page | Effort |
|---|---|---|
| A translation of the app (interface language) | [interface-language.md](interface-language.md) | a few hours, no code skills |
| A subtitle or catalog source | [subtitle-provider.md](subtitle-provider.md) | a day, TypeScript |
| A target language (words, lemmas, levels) | [language-pack.md](language-pack.md) | days, needs a language you know well |
| A streaming or player site for the extension | [extension-site.md](extension-site.md) | a day, TypeScript and browser DevTools |

Read [the rules that get a PR refused](rules.md) before you write code. They are short.

## Set-up (all pages)
You need Node 22 or newer and pnpm (the version in `package.json`, `packageManager`).
```bash
git clone https://github.com/inakilasa/lumiglot && cd lumiglot
pnpm install
pnpm verify        # typecheck + lint + tests + dependency rules; about a minute
pnpm format        # fixes import order and line width if lint fails
```
Work on a branch: `git switch -c feat/my-change`. One PR = one thing. Commit messages: `feat:`, `fix:`, `docs:`, `test:`.

## Tools you can use
Everything here is plain Markdown and works for people and for AI assistants. The files in `.claude/skills/` only point to these pages; the pages are the one source of truth.
