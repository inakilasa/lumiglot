# Providers

Every provider is a plugin folder in `packages/providers/src/<name>/` implementing `SubtitleProvider` or `CatalogProvider` (`packages/core/src/providers/types.ts`). How to add one: `.claude/skills/add-subtitle-provider/SKILL.md`, template in `packages/providers/src/_template/`.

What every provider gets from `ProviderCtx` (enforced, not optional):
- HTTPS only, default port, to the exact `hosts` the provider declares; no redirects; no userinfo in URLs (send keys in headers, never in paths or query strings).
- Keys: a provider can only read the secret names it declares in `secrets`. Changes to a plugin's `hosts`/`secrets` need security review.
- Timeout (10 s default), response size cap (2 MB default, lower per request), optional rate limiter.
- User keys via `ctx.getSecret(name)`; errors are `ProviderError` codes and never contain query strings, keys or bodies.

| Provider | Kind | Auth | Limits | Terms checked | Status |
|---|---|---|---|---|---|
| Manual upload (`readSubtitleUpload`) | local .srt/.vtt file | none, no network | 2 MiB, parser limits (10k cues) | n/a | done (M2-T6) |
| `_template` (api.example.org) | subtitles | `apiKey` | — | n/a (fictional) | example only, not registered |
| TMDB | catalog and posters | user read access token (Bearer header), direct from browser ([ADR-0020](adr/0020-film-catalog.md)) | fair use; attribution required | 2026-12-15, non-commercial OK (maintainer) | done (M2-T3) |
| OpenSubtitles | subtitles | user API key (`Api-Key` header) via the Lumiglot relay ([ADR-0002](adr/0002-subtitle-api-access.md)) | downloads 5/24 h anonymous, more when logged in | 2026-12-15, per-user keys in open-source client OK (maintainer) | done (M2-T5) |

Attribution: the UI must show "This product uses the TMDB API but is not endorsed or certified by TMDB" wherever TMDB data appears (About/Settings).

OpenSubtitles: users paste their API key and may log in (Settings) so downloads use their own quota instead of the relay's shared per-IP anonymous quota. The Jellyfin plugin calls it from the user's own server, without the relay (ADR-0021).

Manual upload is not a `SubtitleProvider` (there is nothing to search or download): it exports `readSubtitleUpload(file)`, which checks type and size before reading, decodes BOM/UTF-8/Windows-1252 and parses with the subtitle limits.
