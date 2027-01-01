# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## REDISEÑO «Un color por película» (#187–#189 publicadas el 31/12/2026; la extensión, en la rama `rediseno-extension`)
- Sustituye a «Emisión» (PR #186, incluido en esta rama; si se fusiona este, #186 sobra). Por qué: `docs/rediseno/direccion-color.md`; sistema: `apps/pwa/DESIGN.md`.
- Vuelta atrás: etiqueta `antes-del-rediseno` (31b8e3c). Mismo esquema de base de datos.
- Pendiente HUMANO: `docs/prueba-rediseno.md` en el iPhone 13; después, fusionar.
- Herramientas fuera del repo (~/lumiglot-rediseno): `e2e-iso.sh` (e2e en Docker sin ocupar los puertos del equipo), `tools/shot.sh recorrido2.ts` y `lleno.ts` (recorrido de capturas).

## Current
- Before launch (branch `claude/project-thread-kk6zcu`, PR open): only languages with a word pack (`STUDY_LANGS`) can be learnt; an older profile of another one moves on load (`data/level.ts` `withStudyLang`). Beta tag on practise aloud, blind listening and the extension, whose popup recommends timing by hand until a speech model runs in the browser (not built).
- M11-T13 done (branch `claude/project-thread-7ej6ro`, PR open, on top of `claude/project-thread-kk6zcu`): Spanish as a study language, with meanings in English (`glossLangOf` in `packages/nlp/src/subtitle-modes.ts`); why: `docs/contributing/spanish.md`. Data rebuilt with `node scripts/build-es-data.mjs`. Speech model `citrinet-es-int8w`. Plugin 0.7.0. HUMAN: M11-T14.
- M12-T6 done (branch `claude/project-thread-pibq9s`, PR open): the server makes native TV apps show the mode chosen on the phone (`apps/jellyfin/server/Playback/TrackKeeper.cs`), and translations stay longer (`src/engine/translations.ts`). Plugin 0.6.1. HUMAN: M12-T2.
- M11-T11 done (branch `claude/project-thread-mog8ye`, PR open): light speech models for French and Italian films, offered on the iPhone too (ADR-0022, `apps/pwa/src/asr/citrinet.ts`). HUMAN: M11-T12, `docs/prueba-voz-frances-italiano.md`.
- M11-T9 done (branch `claude/project-thread-sp46j4`, PR open): Italian as a third study language; why it is built as it is: `docs/contributing/italian.md`. Data rebuilt with `node scripts/build-it-data.mjs` (LUMIGLOT_REPORT=dir writes lists to review). `LanguagePack.ownLevel` lets a pack overrule the level by frequency. Plugin 0.6.0. HUMAN: M11-T10.
- M11-T7 done (branch `claude/project-thread-wvzr6v`, PR open): French as a second study language. One registry, `packages/nlp/src/languages.ts`; data rebuilt with `node scripts/build-fr-data.mjs`. Profile has an optional `levels` by language. Plugin 0.5.0. HUMAN: M11-T8.
- M11-T6 done (branch `claude/project-thread-q6eh2w`, PR open): expressions proposed by their own level (`packages/nlp/src/expressions.ts`), meanings in `data/en-es/expressions.txt`. French is being added on another branch with the same `Mwe` contract. HUMAN: M11-T5.
- M12-T1, T4 and T5 done (T5, words in capitals that stay, on branch `claude/project-thread-pibq9s`, PR open): Jellyfin plugin with the phone as remote; subtitles of a film chosen, searched and timed from the phone (ADR-0021, `apps/jellyfin`). OpenSubtitles not tried with a real key. Next: M12-T2 (HUMAN).
- Catalog with posters (ADR-0020), merged. Follow-up on `claude/project-thread-bm1xdc`: search field on Watch, poster on the continue-watching cover (titles saved without one look it up). Each person uses their own TMDB key (maintainer's choice; a project key on the relay was turned down).
- Linking at hand (branch `claude/project-thread-t0dtg4`, PR open): first in Settings, link icon on Watch, panel over the film (`player/LinkSheet.tsx`); linked devices now belong to the simple mode too. HUMAN: try it on the iPhone + iPad (camera scan over a film while the phone listens is untested on iOS).
- M11-T1..T4 done (branch `claude/project-thread-laqrxx`, on top of `rediseno-nuevo`, PR open): key words before the film, short review after it, hear a word, level before watching. All in `apps/pwa/src/chapter/` + `packages/nlp/src/key-words.ts`. HUMAN: M11-T5.
- M10-T3 PREPARED (branch `m10/t3-npm-prep`, PR open; publishing is HUMAN, task left unticked): `@lumiglot/subtitles` + `@lumiglot/sync` build to `dist` (ESM + .d.ts, no new dependency), public subset in `src/public.ts`, `pnpm check:packages` in CI, `publish-npm.yml` (manual, off, dry run default, OIDC), guide `docs/publicar-npm.md`. Maintainer steps there. Old package READMEs are now `NOTES.md`.
- M10-T4 done (branch `m10/t4-release-please`, PR open): release-please, off by default. Next: M10-T3 preparation (publish is HUMAN), or M9 leftovers. Maintainer steps in `docs/publicar-version.md`; v0.1 waits for M3-T8/M5-T7.
- M10-T2 done: issues #136 to #167 created. Next: M10-T4 (release-please), then M10-T3 preparation (publishing is HUMAN).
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
- OpenSubtitles terms (API + site) could not be read by automated tools. Until a person reads them, saving a TV subtitle file is offered ONLY for the user's own uploads (ADR-0016; `EXPORT_ALLOWED_PROVIDERS` in `apps/pwa/src/export/policy.ts`). The Jellyfin plugin does keep downloads on the user's own server: approved by the maintainer on 2027-01-01 (ADR-0021), terms still unread.
- Terms of Prime Video, Disney+, Max/HBO Max and Filmin must be read by a person in a browser; until then all four are refused (ADR-0015).

## Notes for next session (max 5 bullets)
- Blind listening not tried on a real iPhone/VoiceOver. The diagnostics panel (opened on purpose) still shows heard words.
- Shadowing not tried on a real iPhone (`docs/prueba-m9-t1-repetir.md`). No React test renderer: hooks covered by e2e.
- At M8-T7: replace `EXTENSION_PUBLIC_KEY`/`EXTENSION_ID`, add the store origin to the relay and deploy it.
- Kodi T4a: check first that `websocket-client` (Apache-2.0) still supports Python 3.8.
- Docker e2e runs leave node_modules linked to /work: run `pnpm install --frozen-lockfile` afterwards.
