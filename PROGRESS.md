# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- M8b-T2 (Jellyfin as source) done on branch `m8b/t2-jellyfin-source`, PR open. Next: M8b-T3 (Kodi spike) — or M8-T7 (HUMAN).
- Milestone: M8b in progress. M8b-T1 merged.
- Pending HUMAN: M3-T8, M5-T7, M7c-T6, real YouTube/Jellyfin tries (`docs/prueba-m8b-t2-jellyfin.md`), M8-T4 real tab capture, M8-T2c frames, M8-T5a with the real phone, M8-T5b, M8-T7.

## Last session (max 5 bullets)
- ADR-0017: Jellyfin via an https address only (no mixed-content tricks); a sandboxed same-origin bridge frame (`jellyfin/bridge.html`, `allow-scripts` only, own CSP `connect-src https:`, per-frame nonce) does all server calls; the app's CSP is unchanged.
- Quick Connect sign-in (no password ever), token in `lumiglot-keys`; Disconnect and "delete all keys" call `/Sessions/Logout`.
- `FollowLoop` polls `/Sessions` (2/5/15 s, backoff, stops when the session ends), anchors on `LastPlaybackCheckIn` + server clock (`/System/Time`, fallback `/GetUtcTime`), feeds the existing player clock; manual nudges are an offset. Commands (Pause/Unpause/Seek) count only when a poll shows them; linked remotes use the same path.
- The title (TMDB id, or series name + season/episode) starts the subtitle search; otherwise the search box is filled.
- Checks: pnpm verify green; Docker PWA e2e (see PR); Spanish screenshots in the session scratchpad.

## Blockers (needs human)
- OpenSubtitles terms (API + site) could not be read by automated tools (Cloudflare 403, JS-only docs). Until the maintainer reads them in a browser, saving a TV subtitle file is offered ONLY for the user's own uploaded files (ADR-0016). To allow downloaded ones: add "opensubtitles" to `EXPORT_ALLOWED_PROVIDERS` in `apps/pwa/src/export/policy.ts`. Also try `docs/prueba-m8b-t1-tele.md` on a real TV (BOM or not, file name).
- Terms of Prime Video (Conditions of Use + amazon.es not read), Disney+, Max/HBO Max and Filmin (pages unreadable by automated reading) must be read by a person in a browser; until then all four are refused. Decide per service (ADR-0015).

## Notes for next session (max 5 bullets)
- At M8-T7: replace `EXTENSION_PUBLIC_KEY`/`EXTENSION_ID`, add the store origin to the relay and deploy it, change the gecko id from `.invalid` (see PUBLICAR.md).
- Jellyfin not measured on real TVs: precision depends on the TV client's reports (Android TV cadence unknown). Safari on iPhone not tried with the bridge (Playwright WebKit only).
- The bridge bundle is ~92 KB (full zod); `zod/mini` could shrink it if it matters.
- Docker e2e runs leave node_modules linked to /work: run `pnpm install --frozen-lockfile` afterwards.
- Jellyfin e2e: `e2e/jellyfin-mock.ts` (local mock server); the build accepts `http://localhost` only with `VITE_JELLYFIN_TEST=1`.
