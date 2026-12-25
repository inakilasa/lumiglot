# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- M8b-T1 (TV subtitle file export) done on branch `m8b/t1-tv-subtitle-export`, PR open. Next: M8b-T2 (Jellyfin as source) — or M8-T7 (HUMAN).
- Milestone: M8 in progress. M8-T6 (permissions + store texts) done on branch `m8/t6-permissions-store`, PR open.
  Next: M8-T7 (HUMAN, publish): follow `docs/store/PUBLICAR.md`.
- Pending HUMAN: M3-T8, M5-T7, M7c-T6, real YouTube/Jellyfin tries, M8-T4 real tab capture, M8-T2c frames, M8-T5a with the real phone, M8-T5b, M8-T7.

## Last session (max 5 bullets)
- Permissions reviewed (ADR-0015): all kept, narrowest forms already; `manifest.test.ts` fails on an unjustified permission, install-time host, web_accessible_resources or loosened CSP. Added `icons` (16/32/48/128).
- Refused by default next to Netflix: primevideo.com, disneyplus.com, hbomax.com, max.com, filmin.es/.com, all Amazon sites (Prime Video lives there) (one list in `shared/sites.ts`, tests, ES/EN message).
- YouTube checked against ADR-0010: same as the code.
- `docs/store/`: listings ES/EN, privacy policy ES/EN, 6 pictures 1280x800 + icon, `PUBLICAR.md`.
- Checks: pnpm verify green; Docker ext e2e (see PR).

## Blockers (needs human)
- OpenSubtitles terms (API + site) could not be read by automated tools (Cloudflare 403, JS-only docs). Until the maintainer reads them in a browser, saving a TV subtitle file is offered ONLY for the user's own uploaded files (ADR-0016). To allow downloaded ones: add "opensubtitles" to `EXPORT_ALLOWED_PROVIDERS` in `apps/pwa/src/export/policy.ts`. Also try `docs/prueba-m8b-t1-tele.md` on a real TV (BOM or not, file name).
- Terms of Prime Video (Conditions of Use + amazon.es not read), Disney+, Max/HBO Max and Filmin (pages unreadable by automated reading) must be read by a person in a browser; until then all four are refused. Decide per service (ADR-0015).

## Notes for next session (max 5 bullets)
- At M8-T7: replace `EXTENSION_PUBLIC_KEY`/`EXTENSION_ID`, add the store origin to the relay and deploy it, change the gecko id from `.invalid` (see PUBLICAR.md).
- AMO needs the source code zip + build README (generated code); not prepared.
- Chrome fee, 132-character limit and `.invalid` acceptance were not in the docs read: check in the dashboards.
- Docker e2e runs leave node_modules linked to /work: run `pnpm install --frozen-lockfile` afterwards.
- Store pictures show our test page (title visible); regenerate with `e2e-ext/store-shots.spec.ts` if the UI changes.
