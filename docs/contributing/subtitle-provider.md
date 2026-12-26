# Add a subtitle or catalog provider

A provider is a small plugin that searches (and downloads) subtitles, or looks up films and series. Examples: `packages/providers/src/opensubtitles/` (subtitles), `packages/providers/src/tmdb/` (catalog).

**Honest status:** the Watch screen of the app calls OpenSubtitles and TMDB directly (`apps/pwa/src/settings/access.ts`). A new provider you add and register is tested and ready, but the app does not list providers yet, so it is not shown to users until a follow-up change wires it in (see M10 in the [roadmap](../ROADMAP.md)). Say so in your PR; a maintainer will help with that step.

## What you need
- The provider's public API terms, **read by you**: do they allow a client app, what are the rate limits, how does auth work? If the terms forbid it, stop and say so in the issue ([rules](rules.md)).
- Node 22+, pnpm, and the set-up in [the guides index](README.md).
- A free API key for the service only if you want to try it by hand. Tests never need one.

## Steps
1. **Copy the template.** `cp -r packages/providers/src/_template packages/providers/src/<name>` (lower-case, no spaces). Plugin folders may not import each other (`pnpm deps` fails if they do); share code through `@lumiglot/core`.
2. **Rename.** Change, in `index.ts`: `exampleProvider` (also in `index.test.ts`), `PROVIDER_ID`, `HOST` (`api.example.org`, also in the test URLs), `displayName: "Example (template)"` and `termsUrl: "https://example.org/terms"`; in `index.test.ts` also the `"example"` provider id. The fixtures hold no names to change.
3. **Describe the answer with zod.** Only the fields you use, with limits (`.max(...)`). Anything else the service sends is ignored. Put big schemas in `schema.ts` like the other plugins.
4. **Map to Lumiglot's types.** `SubtitleCandidate` (`providerId`, `id`, `lang`, `release`, `format: "srt" | "vtt"`, …) for subtitles; `CatalogItem` for catalogs. Types are in `packages/core/src/providers/types.ts`; do not change core.
5. **Talk to the network only through `ctx`:** `ctx.requestJson(request, schema)` and `ctx.requestText(request)`. The context enforces HTTPS, the exact `hosts` you declare, no redirects, a timeout and a size cap. Put the key in a header, never in the URL.
6. **Secrets.** List the names in `secrets: ["apiKey"]`; read with `ctx.getSecret("apiKey")`. Never from `process.env` or code.
7. **Tests with fixtures.** Put small recorded answers (anonymised, a few entries) in `__fixtures__/` and serve them with `fakeFetch` from `@lumiglot/core/testing`. Test: a search, a download, a missing key, an unexpected answer. No live network.
8. **Register.** In `packages/providers/src/index.ts` import it and add it to `subtitleProviders` (or `catalogProviders`).
9. **Document.** Add a row to the table in [docs/PROVIDERS.md](../PROVIDERS.md): name (must match `displayName`), auth, limits, the date you read the terms and what you concluded.

## Test it
```bash
pnpm vitest run packages/providers          # your tests + the registry checks
pnpm verify
```
If lint fails (import order, line width), run `pnpm format` and verify again.

`registry.test.ts` fails if your id is not unique, a host is not a bare host name, `termsUrl` is not https, or `docs/PROVIDERS.md` does not contain your `displayName` (use the full, distinctive name in the row).

## Check it by hand (optional)
There is no UI for it yet. Write a throw-away script or test that builds a context with `createProviderContext` (see `index.test.ts`) and passes a real `fetch`, then search for a film you know. Do not commit it, and never commit your key.

## Common mistakes
- A key in the URL or in a fixture. Keys go in headers; fixtures hold no keys.
- `hosts` with a path or scheme (`https://api.x.org/v1`). It is the bare host: `api.x.org`.
- Trusting the answer: forgetting `.max()` on arrays and strings.
- Fixtures copied from the service in full. Keep them small, and only text you may redistribute.
- Importing another plugin folder.

## PR checklist
- [ ] Terms read, link and date in `docs/PROVIDERS.md`, no refusal in the [rules](rules.md)
- [ ] zod on every answer, errors are `ProviderError`s, no key in any URL, log or fixture
- [ ] Tests with fixtures, no live network
- [ ] Registered in `packages/providers/src/index.ts`
- [ ] `pnpm verify` green
