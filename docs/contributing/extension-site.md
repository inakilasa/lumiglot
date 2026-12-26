# Add a site to the extension

The extension draws a movable subtitle box over a video. A *site adapter* tells it where the video is, what time it is, and which subtitle lines the page shows.

**First check you need one.** The *generic* adapter already works on any page with a normal `<video>` that has text tracks (Jellyfin's web player works this way). Open `apps/extension/test-page/generic.html` for an example. You only need a site adapter when the site draws its captions itself, like YouTube (`apps/extension/src/services/youtube.ts`). Ask first in an issue.

## What you need
- The site's terms of use, **read by you**, and the [rules](rules.md). Netflix, Prime Video, Disney+, Max/HBO Max and Filmin are refused: no adapter for them, ever, without a new ADR by the maintainer.
- Chrome or Firefox (140+), and the set-up in [the guides index](README.md).
- A page of that site with a video and captions you are allowed to watch.

## How it works (so you know what not to do)
The adapter runs inside the page *after the user turns the box on for that one site* (the browser then asks for access to that site). It reads what the player already shows: captions on screen, the `<video>` clock. It makes no network request, never touches DRM, and never downloads or records the stream. Everything it reads from the page (titles, captions) is untrusted text.

## Steps
1. **Create `apps/extension/src/services/<site>.ts`** exporting a `ServiceAdapter` (`id`, `matches(doc)`, `connect(doc)`); the types and the meaning of every method are in `apps/extension/src/services/adapter.ts`. `matches` must be cheap and check the host name (`doc.location.hostname`). `connect` returns an `AdapterSession` (or `null`) with the clock, play state, `cues()`, `language()`, `pause/play/seek`, `onChange`, `dispose`. `youtube.ts` is a good model (82 lines, the page work is split into `youtube-dom.ts`, `youtube-captions.ts`, `youtube-watcher.ts`).
2. **Register it** in `apps/extension/src/services/registry.ts`, before `genericAdapter` (specific adapters first, the generic one last).
3. **Do not touch the manifest.** Site access is asked at run time for the one site; no new `host_permissions`. If you think you need a permission, stop and open an issue: it needs an ADR.
4. **Language.** If the page does not say the caption language, use `guessLanguage` (`language-guess.ts`) like YouTube does.
5. **Notices.** If there is nothing to show for a reason the user can fix ("captions are off", "live"), return it from `notice()` (the `AdapterNotice` values in `adapter.ts`).
6. **Tests** next to the file (`<site>.test.ts`): a small fake of the page's DOM (see `youtube.test.ts`): captions appear, captions turn off, the page changes video without reloading, `dispose` stops everything. `registry.test.ts` also checks that no adapter claims a refused domain.

## Test it
```bash
pnpm vitest run apps/extension
pnpm verify
```
If you change what the overlay does, also run `pnpm e2e` (Playwright; see `apps/extension/README.md`).

## Check it by hand
```bash
pnpm --filter @lumiglot/extension build            # Chrome -> apps/extension/.output/chrome-mv3
```
1. Chrome: `chrome://extensions` → Developer mode → *Load unpacked* → that folder. (Firefox: `pnpm --filter @lumiglot/extension build:firefox`, then `about:debugging#/runtime/this-firefox` → *Load Temporary Add-on…*.)
2. Open a video page of the site, click the Lumiglot icon, turn on *Subtitle box on this site*, allow the site.
3. Play with captions on: the box shows the lines in time. Pause, seek, change video, turn captions off, go full screen. Note what happens in the PR, with the browser and version.

## Common mistakes
- `matches` that is true on every page (it hides the generic adapter, which is tried after).
- `innerHTML` or reading page text as HTML. Use `textContent`.
- Keeping timers or observers after `dispose`.
- A host check like `includes("site")`: `notsite.evil.com` matches. Compare the host name exactly or by its end with a dot.
- Adding a network request, an injected page script, or a permission.

## PR checklist
- [ ] Site terms read; not a refused service ([rules](rules.md)); no DRM, no stream download
- [ ] No new permission or host; no `innerHTML`; no network
- [ ] Registered before `genericAdapter`; test with a fake page; `dispose` tested
- [ ] Tried by hand in a real browser (say which, and what you saw)
- [ ] `pnpm verify` green
