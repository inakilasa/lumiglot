# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- M9-T3 (stats & streaks) done on branch `m9/t3-stats-streaks`, PR open. Next: M9-T1b or M9-T4. Device try: `docs/prueba-m9-t3-progreso.md`.
- M9-T2 (blind listening) done on branch `m9/t2-blind-listening`, PR open. Next: M9-T1b or M9-T3.
- M8b-T4a/b/c ON HOLD (Kodi licence, see Blockers).
- Pending HUMAN: M3-T8, M5-T7, M7c-T6, M8-T7, M8b-T5, real YouTube/Jellyfin tries, M8-T4/T2c/T5a/T5b, `docs/prueba-m9-t1-repetir.md` and now `docs/prueba-m9-t2-sin-subtitulos.md` on the iPhone 13.

## Last session (max 5 bullets)
- M9-T3: core `stats/` (pure: day keys by IANA zone, steps, streak, summary, merge) + `storage/stats.ts`; PWA `stats/` (hooks, Home section). Rules: streak day = 5 min or 5 reviews, one grace day; minutes count whenever the clock runs with subtitles open (any tab/screen, not held, not linked-screen mode).
- Not tried on a real iPhone: locked-phone counting is conservative (ticks capped). Hook logic covered by e2e only (no React renderer).
- `player/blind.ts` (pure, tested): reveal = line on now or last spoken; hides 3 s after next line starts, on seek back (2 s nudge slack), or by button; held = frozen. Count sets passed/asked (never doubles), memory only.
- Covered while on: current line (placeholder button, same size), previous, glossary (rebuilt per asked line), "Last lines" (closed; never the line on now; opening counts as asked), search view (no words/lines text), sync line (behind "Show the lines to sync").
- Linked screens keep showing subtitles; the phone says so under the switch. Black view: dim placeholder, tap = reveal.
- `display.blind` optional in the profile schema. e2e `e2e/blind.spec.ts` (hidden text not in the page); shots `e2e/blind-shots.spec.ts` with SHOTS_DIR.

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
