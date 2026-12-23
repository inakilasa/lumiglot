# @lumiglot/extension

WXT browser extension (Manifest V3, Chrome + Firefox). Rules: [CLAUDE.md](CLAUDE.md).

**State (M8-T1b):** a transparent subtitle box over a video that you can move and resize, with three modes (original / + my language / + hard words), a word panel (click a word: offline dictionary, save it) and an options page (mode, level, language, saved words, export, delete). It works on our local test page and on YouTube watch pages (M8-T2); generic video and Netflix are adapters for M8-T2b and T3. Saved words reach the phone in M8-T5. Not on any store.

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

## Modes, words, data

- Modes come from `@lumiglot/nlp` (`modeLayers`, `modeNotice`), the same logic as the PWA. In *+ my language* both lines are readable at once; a missing second track is said in one short line and the original line stays. Adapters may offer `nativeCues()` (optional second track).
- A click on a word (not a drag; Enter/Space with the keyboard) opens the panel: lemma, expressions, saving. Optionally the film pauses while it is open (only if it was playing and the adapter can) and resumes on closing.
- The dictionary (1.2 MB) and the frequency list (194 KB) are the repo's `data/` files, copied into the build (not bundled in any script, not web-accessible). Only the background reads them, the first time a mode or a word needs them (cold click-to-entry about 140 ms in the e2e). The injected script asks the background by message (sender, origin-enabled and zod checks) and stays small (overlay.js 130 kB release; 105 kB in M8-T1a).
- Saved words live in `storage.local` under `saved`, written only by the background; the page's script never reads them. The options page exports them as a PWA backup file (`lumiglot-backup` v1, only the `saved` table). The app cannot import it by itself yet: core has `importBackup`, but it replaces everything, and no import screen exists (M8-T5 needs a merge import).
- Shadow root: closed in real builds, open only in the test builds (so Playwright can look inside); one e2e uses a closed test build to prove the page sees nothing.
- A bare full-screen `<video>` cannot hold the box; the popup says what to do.

## YouTube (M8-T2)

Reads the captions the player draws on screen (turn CC on); see [ADR-0010](../../docs/adr/0010-youtube-captions-route.md) for sources, date and limits. Shows a short message when CC is off, the video has none, or it is live; hides YouTube's own caption text only while the box shows lines; ignores ads; follows YouTube's single-page moves (other video, home/miniplayer, Shorts). There is no second-language track on this route, so "+ my language" says so; "+ hard words" works. `test-page/youtube.html` (served at `/watch?v=aaaaaaaaaaa`) imitates the needed page structure with our own video and captions; CI never contacts YouTube.

## Tests

- Unit: `pnpm test apps/extension` (placement geometry, messages, modes, lookups, saved words and the file the app accepts, permission lifecycle).
- End to end (Chromium with the unpacked extension on the test page): `pnpm exec playwright test -c playwright.ext.config.ts` (needs Playwright's Chromium; the Playwright Docker image works). The test build grants `http://127.0.0.1/*` up front because a test cannot click the browser's permission prompt; real builds never do.

## En español (para Iñaki)

Esta es la primera versión de la extensión: un cuadro de subtítulos transparente que puedes mover y cambiar de tamaño, y que se queda donde lo dejes en cada web. Por ahora solo funciona en nuestra página de prueba.

**Cargarla en Chrome:** `pnpm install` y `pnpm --filter @lumiglot/extension build:test`. Luego `chrome://extensions`, activa «Modo de desarrollador», «Cargar descomprimida» y elige la carpeta `apps/extension/.output-test/chrome-mv3`.

**Cargarla en Firefox (140 o más):** `pnpm --filter @lumiglot/extension build:test:firefox`. Luego `about:debugging#/runtime/this-firefox`, «Cargar complemento temporal…» y elige `apps/extension/.output-test/firefox-mv3/manifest.json`. Se borra al cerrar Firefox.

**Probarla:** `node apps/extension/test-page/serve.mjs`, abre `http://127.0.0.1:4180/index.html`, pulsa el icono de Lumiglot y activa «Cuadro de subtítulos en esta web» (el navegador te pedirá permiso solo para esa web). Dale a reproducir. Arrastra el cuadro con el ratón o con las flechas del teclado; «Inicio» lo devuelve a su sitio. Todavía no hay modos ni consulta de palabras (llegan en la siguiente tarea).

### YouTube (M8-T2)

Carga la extensión (`build` normal sirve), abre un vídeo en youtube.com, pulsa el icono de Lumiglot y activa «Cuadro de subtítulos en esta web» (permiso solo para youtube.com). Activa los subtítulos (CC) del reproductor: el cuadro los muestra y oculta los de YouTube. Solo conoce las líneas que ya has visto. No hay segundo idioma en YouTube (lo dice el cuadro); «palabras difíciles» sí funciona.

### Novedades de esta versión (M8-T1b)

- **Tres modos** (en la ventanita del icono o en Opciones): *Original*, *Original + mi idioma* (las dos líneas a la vez, nítidas) y *Original + palabras difíciles* (solo las palabras que probablemente no entiendes por tu nivel, con su traducción). Si falta algo (por ejemplo el vídeo no trae subtítulos en tu idioma) lo dice en una línea corta y la original no desaparece.
- **Pulsa una palabra** del cuadro: se abre un panel con el diccionario sin conexión y un botón *Guardar palabra*. Con el teclado: Tab hasta la palabra y Intro; Escape cierra. Opcionalmente la película se pausa mientras el panel está abierto y sigue al cerrarlo (solo si estaba en marcha).
- **Opciones** (enlace en la ventanita): modo, nivel, idioma, pausar al abrir una palabra, número de palabras guardadas, *Exportar* (archivo con el formato de copia de seguridad de la app) y *Borrar* (pide confirmación).
- La app del móvil todavía **no puede importar** ese archivo sola (llegará con M8-T5).
- Si un vídeo se pone a pantalla completa él solo, el cuadro no puede mostrarse: la ventanita te lo explica (usa el botón de pantalla completa del reproductor, o F11).
- Para probarla igual que antes (`build:test` + página de prueba); ahora la página de prueba tiene subtítulos en inglés y en español (`?nonative` para probar sin los de tu idioma).
