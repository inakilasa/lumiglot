# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## REDISEÑO DE LA INTERFAZ (rama `rediseno-interfaz`, encargo en ~/lumiglot-rediseno/ENCARGO.md)
Vuelta atrás: etiqueta `antes-del-rediseno` (31b8e3c). Un solo PR al acabar. Checklist:
- [x] Inventario de funciones (`docs/rediseno/inventario.md`) y capturas del antes (~/lumiglot-rediseno/antes)
- [x] Impeccable init (PRODUCT.md), document, critique, audit del estado actual
- [x] 3 direcciones exploradas y elegida (docs/rediseno/direcciones.md)
- [x] Tokens + fuentes OFL + componentes base; styles.css dividido (`src/styles/`, `apps/pwa/DESIGN.md`)
- [x] Modos: `src/ui-mode/features.ts` decide, perfil `ui` opcional + prueba contra esquema antiguo
- [x] Navegación 3 destinos + barra de película; primer uso; Ver (archivo sin clave, ejemplo)
- [x] Reproductor: Sincronizar (automático / a mano), fila rápida, paneles; vista negra intacta
- [x] Mis palabras (guardadas/repaso/progreso); Ajustes por secciones; dispositivos
- [x] e2e adaptadas (fixture `e2e/fixtures.ts`, ayudas `e2e/nav.ts`): suite completa verde salvo un objetivo de 23 px ya corregido (a11y.spec verde)
- [ ] Estados vacío/cargando/error/sin conexión; adapt/harden/polish; critique+audit de nuevo
- [ ] Recorrido 320/360/1024/horizontal/200 %/es-en; verify, e2e, build, budget; PR

## Current
- M10-T3 PREPARED (branch `m10/t3-npm-prep`, PR open; publishing is HUMAN, task left unticked): `@lumiglot/subtitles` + `@lumiglot/sync` build to `dist` (ESM + .d.ts, no new dependency), public subset in `src/public.ts`, `pnpm check:packages` in CI, `publish-npm.yml` (manual, off, dry run default, OIDC), guide `docs/publicar-npm.md`. Maintainer steps there. Old package READMEs are now `NOTES.md`.
- M10-T4 done (branch `m10/t4-release-please`, PR open): release-please, off by default. Next: M10-T3 preparation (publish is HUMAN), or M9 leftovers. Maintainer steps in `docs/publicar-version.md`; v0.1 waits for M3-T8/M5-T7.
- M10-T2 done: issues #136 to #167 created. Next: M10-T4 (release-please), then M10-T3 preparation (publishing is HUMAN).
- M10-T1 (contributor walkthroughs) done on branch `m10/t1-contributing`, PR open. Next: M10-T2 (issues, human-approved) or M9 leftovers T1b/T3b/T4b. M8b-T4 stays on hold.
- M9-T5 (performance budget) done on branch `m9/t5-performance`, PR open. Next: M9-T1b/T3b/T4b leftovers or M10.
- M9-T4 (accessibility pass) done on branch `m9/t4-accessibility`, PR open. Next: M9-T5 or M9-T4b (after the VoiceOver try). Device try: `docs/prueba-m9-t4-accesibilidad.md`.
- M9-T3 (stats & streaks) done on branch `m9/t3-stats-streaks`, PR open. Next: M9-T1b or M9-T4. Device try: `docs/prueba-m9-t3-progreso.md`.
- M9-T2 (blind listening) done on branch `m9/t2-blind-listening`, PR open. Next: M9-T1b or M9-T3.
- M8b-T4a/b/c ON HOLD (Kodi licence, see Blockers).
- Pending HUMAN: M3-T8, M5-T7, M7c-T6, M8-T7, M8b-T5, real YouTube/Jellyfin tries, M8-T4/T2c/T5a/T5b, `docs/prueba-m9-t1-repetir.md` and now `docs/prueba-m9-t2-sin-subtitulos.md` on the iPhone 13.

## Last session (max 5 bullets)
- M10-T1: guides in `docs/contributing/` (one source; `.claude` skills point to them). Walked each path: found old paths wrong and four app-wide English/OpenSubtitles hard-wirings (ROADMAP M10-T1b–e). New guards: doc link test, provider registry test, adapter-vs-refused-domains test, `checkPack` for new packs.
- M9-T5: initial JS 279 → 181 KB gzip by loading Watch, Player, Saved, Review, Placement, Settings on demand (still precached). `ScreenBoundary` = delayed loading line + clear message and manual reload when a chunk is gone (never reloads itself). Guard `apps/pwa/check-bundle-budget.ts` in CI. LCP lab 2088 → 1592 ms (`scripts/measure-lcp.mjs`, Docker only, not in CI). A new version now waits: Home shows "Update now" (`src/update/`); the page never reloads itself mid-film.
- M9-T4: audit first, then fix (Home h1→h3, 44 px summaries, 200 % text overflow, nav current page not by colour, `lang` on language buttons, Jellyfin/key errors tied to fields, forced-colours, ext popup/options `lang`, dark-mode red and link focus ring). Black-view dots stay dim by agreement (documented in `docs/ACCESSIBILITY.md`); button named, ringed, with a twin in the controls.
- Guards: `a11y/contrast.test.ts` (tokens → ratios) and `e2e/a11y.spec.ts` (+ one call in screen-mode.spec) — no axe (MPL-2.0).
- M9-T3/T2 details live in their ROADMAP entries; blind listening and stats were not tried on a real iPhone.

## Blockers (needs human)
- Kodi add-on licence (ADR-0018): is a Python Kodi add-on forced to GPL? Official Kodi repo, or only a zip / own repo? Until decided, T4 stays on hold (MIT like the repo). Also: allow the relay origin `kodi-addon://service.lumiglot` and deploy it at T4b.
- OpenSubtitles terms (API + site) could not be read by automated tools. Until a person reads them, saving a TV subtitle file is offered ONLY for the user's own uploads (ADR-0016; `EXPORT_ALLOWED_PROVIDERS` in `apps/pwa/src/export/policy.ts`).
- Terms of Prime Video, Disney+, Max/HBO Max and Filmin must be read by a person in a browser; until then all four are refused (ADR-0015).

## Notes for next session (max 5 bullets)
- Blind listening not tried on a real iPhone/VoiceOver. The diagnostics panel (opened on purpose) still shows heard words.
- Shadowing not tried on a real iPhone (`docs/prueba-m9-t1-repetir.md`). No React test renderer: hooks covered by e2e.
- At M8-T7: replace `EXTENSION_PUBLIC_KEY`/`EXTENSION_ID`, add the store origin to the relay and deploy it.
- Kodi T4a: check first that `websocket-client` (Apache-2.0) still supports Python 3.8.
- Docker e2e runs leave node_modules linked to /work: run `pnpm install --frozen-lockfile` afterwards.
