# @lumiglot/extension

WXT browser extension (Manifest V3, Chrome + Firefox). Rules: [CLAUDE.md](CLAUDE.md).

**State (M8-T1a):** a transparent subtitle box over a video, in a shadow DOM, that you can move and resize. It works on our local test page only; YouTube, generic video and Netflix are adapters for M8-T2, T2b and T3. Modes, word lookup and saving words come in M8-T1b. Not on any store.

## Build and try it

```sh
pnpm install
pnpm --filter @lumiglot/extension build            # Chrome  -> apps/extension/.output/chrome-mv3 (no test page inside)
pnpm --filter @lumiglot/extension build:test       # Chrome + our test page -> .output-test/chrome-mv3
pnpm --filter @lumiglot/extension build:test:firefox   # Firefox + test page -> .output-test/firefox-mv3
pnpm --filter @lumiglot/extension build:firefox    # Firefox, release build -> .output/firefox-mv3
node apps/extension/test-page/serve.mjs            # test page at http://127.0.0.1:4180/index.html
```

1. **Chrome:** `chrome://extensions` → turn on *Developer mode* → *Load unpacked* → choose `apps/extension/.output-test/chrome-mv3` (the test build; the release build has no adapter yet, so it shows nothing anywhere).
2. **Firefox (140 or newer):** `about:debugging#/runtime/this-firefox` → *Load Temporary Add-on…* → choose `apps/extension/.output-test/firefox-mv3/manifest.json`. Temporary add-ons disappear when Firefox closes.
3. Open the test page, click the Lumiglot icon and turn on *Subtitle box on this site*. The browser asks for access to **that one site** only. Press play: the subtitle box appears at the bottom centre.

The box: drag it, or focus it (Tab) and use the arrow keys (Shift = bigger steps, Alt + left/right = narrower/wider, Home = back to the usual place). The edge handles and the "back to the usual place" button show when you hover it. *Move and resize the box* in the popup shows a sample line so you can place it with no subtitle on screen. The place is remembered per site, relative to the video.

## Permissions

Nothing is requested at install except `activeTab` (the popup reads the address of the tab you click it on), `scripting` (inject the box after you turn it on) and `storage` (your settings). Site access is **optional** (`https://*/*`, plus localhost in the test build only) and asked one site at a time (browsers match by host name, so allowing `https://example.com:8443` allows that host on every port) when you turn the box on; turning it off gives it back. No `<all_urls>`, no remote code, no `eval`; extension pages run with `script-src 'self'`.

## Tests

- Unit: `pnpm test apps/extension` (placement geometry, messages).
- End to end (Chromium with the unpacked extension on the test page): `pnpm exec playwright test -c playwright.ext.config.ts` (needs Playwright's Chromium; the Playwright Docker image works). The test build grants `http://127.0.0.1/*` up front because a test cannot click the browser's permission prompt; real builds never do.

## En español (para Iñaki)

Esta es la primera versión de la extensión: un cuadro de subtítulos transparente que puedes mover y cambiar de tamaño, y que se queda donde lo dejes en cada web. Por ahora solo funciona en nuestra página de prueba.

**Cargarla en Chrome:** `pnpm install` y `pnpm --filter @lumiglot/extension build:test`. Luego `chrome://extensions`, activa «Modo de desarrollador», «Cargar descomprimida» y elige la carpeta `apps/extension/.output-test/chrome-mv3`.

**Cargarla en Firefox (140 o más):** `pnpm --filter @lumiglot/extension build:test:firefox`. Luego `about:debugging#/runtime/this-firefox`, «Cargar complemento temporal…» y elige `apps/extension/.output-test/firefox-mv3/manifest.json`. Se borra al cerrar Firefox.

**Probarla:** `node apps/extension/test-page/serve.mjs`, abre `http://127.0.0.1:4180/index.html`, pulsa el icono de Lumiglot y activa «Cuadro de subtítulos en esta web» (el navegador te pedirá permiso solo para esa web). Dale a reproducir. Arrastra el cuadro con el ratón o con las flechas del teclado; «Inicio» lo devuelve a su sitio. Todavía no hay modos ni consulta de palabras (llegan en la siguiente tarea).
