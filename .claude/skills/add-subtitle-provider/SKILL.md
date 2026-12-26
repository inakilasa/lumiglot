---
name: add-subtitle-provider
description: Adds a new subtitle or catalog provider as a plugin under packages/providers. Use when a task or issue asks to support a new subtitle source.
---
# Add a provider

The steps live in one place: `docs/contributing/subtitle-provider.md`. Follow it. Rules that get a PR refused: `docs/contributing/rules.md`.

Agent notes only:
- Use the researcher subagent to read the provider's terms, rate limits, auth and CORS first. If the terms forbid client use or cannot be read: stop and write it in PROGRESS.md "Blockers".
- A new site for the extension is a different task: `docs/contributing/extension-site.md`.
