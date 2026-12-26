# Rules that get a pull request refused

These are not style. A PR that breaks one is closed or sent back. If you are unsure, ask in the issue before you write code.

## Licences
- **Code you add:** MIT, like the repo. Do not copy code from GPL, AGPL or "source available" projects.
- **New dependency:** avoid it. If you need one: licence MIT, Apache-2.0, BSD or ISC, still maintained, small. Explain size, licence and maintenance in the PR. Packages with other licences (GPL, MPL, CC-NC, "free for non-commercial") are refused.
- **Data files** (word lists, dictionaries, fixtures): public domain, CC0, CC BY or CC BY-SA, or MIT/Apache. Put a `SOURCE.md` next to them with the original URL, the licence, and what you changed, and the licence text in `LICENSE` (see `data/en/`). No Oxford, Cambridge, Collins or other copied commercial lists. No subtitle text you cannot redistribute: test fixtures must be your own text or public domain.

## Services the extension refuses
The extension never runs on Netflix, Prime Video (all Amazon sites), Disney+, Max/HBO Max and Filmin. Their terms do not clearly allow an add-on over the player, or we could not read them ([ADR-0012](../adr/0012-netflix-terms-reading.md), [ADR-0015](../adr/0015-other-services-and-permissions-review.md)). The list is `REFUSED_DOMAINS` in `apps/extension/src/shared/sites.ts`. A PR that adds an adapter for one of them, or takes one off the list, is refused. Only the maintainer can change it, with a new ADR that quotes the terms. A test fails if a site adapter matches a refused domain.

A subtitle **source** gets the same care: a provider needs a public API whose terms let a client app use it. If the terms forbid it or you cannot read them, stop and say so in the issue.

## Video and DRM
- Never touch DRM or encrypted media. Never download, record or save a video or audio stream.
- The extension reads what the user's own player already shows on the user's own screen (captions on screen, text tracks), or tab audio after a click, on the device only.

## Permissions, privacy, secrets
- **Minimal permissions.** The manifest asks for `activeTab`, `scripting`, `storage` and optional site access. A new permission or host needs an ADR and a security review. `apps/extension/src/manifest.test.ts` fails without a written reason.
- **No telemetry.** No analytics, no crash reporters, no "phone home". Audio never leaves the device.
- **No secrets in git.** No API keys, tokens, passwords, personal addresses or emails, not even in tests or fixtures. Users paste their own keys at run time; code reads them through `ctx.getSecret(name)`.

## Untrusted text
Subtitle text, API answers, page text and (later) model output are untrusted. Render it as text. No `dangerouslySetInnerHTML`, no `innerHTML`, no `eval`. Check every boundary (network, storage, files) with zod and set size limits.

## Size and style
- TypeScript `strict`; no `any`, no `@ts-ignore`.
- Files under 300 lines, functions under 50 lines. One module, one job.
- A bug fix starts with a test that fails. Logic has unit tests.
- No live network in unit tests: use fixtures.

## Checklist you can paste in your PR
- [ ] `pnpm verify` is green
- [ ] Licences of code, dependencies and data are allowed (see above), `SOURCE.md` added for data
- [ ] No secrets, no telemetry, no new permission
- [ ] Untrusted text is rendered as text
- [ ] Not a refused service; no DRM, no stream download
