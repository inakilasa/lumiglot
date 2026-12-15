---
name: add-subtitle-provider
description: Adds a new subtitle or catalog provider as a plugin under packages/providers. Use when a task or issue asks to support a new subtitle source.
---
# Add a provider

1. Researcher subagent: confirm the provider has a public API, its terms allow client use, rate limits, auth, CORS. If terms forbid it → stop, write blocker.
2. Copy `packages/providers/src/_template` to `packages/providers/src/<name>` (plugin folders may not import each other).
3. Implement the `SubtitleProvider` / `CatalogProvider` interface from `packages/core/src/providers/types.ts` only. No changes to core unless the ROADMAP task says so.
4. zod-validate every response. Map errors to `ProviderError` codes. Respect rate limits (built-in limiter).
5. API key (if any) comes from `ctx.getSecret("<name>")`, never from env or code. Network only via `ctx.requestJson`/`ctx.requestText` (HTTPS to the provider's declared `hosts`).
6. Tests with recorded fixtures in `__fixtures__` (small, anonymised) served by `fakeFetch` from `@lumiglot/core/testing`. No live network in unit tests.
7. Register in `packages/providers/src/index.ts`, add a row to `docs/PROVIDERS.md` (name, auth, limits, terms URL).
