# Providers

Every provider is a plugin folder in `packages/providers/src/<name>/` implementing `SubtitleProvider` or `CatalogProvider` (`packages/core/src/providers/types.ts`). How to add one: `.claude/skills/add-subtitle-provider/SKILL.md`, template in `packages/providers/src/_template/`.

What every provider gets from `ProviderCtx` (enforced, not optional):
- HTTPS only, default port, to the exact `hosts` the provider declares; no redirects; no userinfo in URLs (send keys in headers, never in paths or query strings).
- Keys: a provider can only read the secret names it declares in `secrets`. Changes to a plugin's `hosts`/`secrets` need security review.
- Timeout (10 s default), response size cap (2 MB default, lower per request), optional rate limiter.
- User keys via `ctx.getSecret(name)`; errors are `ProviderError` codes and never contain query strings, keys or bodies.

| Provider | Kind | Auth | Limits | Terms checked | Status |
|---|---|---|---|---|---|
| `_template` (api.example.org) | subtitles | `apiKey` | — | n/a (fictional) | example only, not registered |
| TMDB | catalog | user API key | to be filled in M2-T1 (HUMAN) | pending | blocked on M2-T1 |
| OpenSubtitles | subtitles | user API key | to be filled in M2-T1 (HUMAN) | pending | spike in M2-T4 |
