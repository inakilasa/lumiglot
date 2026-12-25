# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- M8b-T3 (Kodi spike) done on branch `m8b/t3-kodi-spike`, PR open (docs only). Next: M8b-T4a (Kodi add-on core) — or M8-T7 (HUMAN).
- Milestone: M8b in progress. M8b-T1 merged; M8b-T2 PR open.
- Pending HUMAN: M3-T8, M5-T7, M7c-T6, real YouTube/Jellyfin tries (`docs/prueba-m8b-t2-jellyfin.md`), M8-T4 real tab capture, M8-T2c frames, M8-T5a with the real phone, M8-T5b, M8-T7.

## Last session (max 5 bullets)
- ADR-0018 (facts from the Kodi source; kodi.wiki/docs.kodi.tv refuse tools): the Kodi add-on is one more linked device on the relay (link protocol v1 + optional messages), outbound TLS only, nothing listens on Kodi; crypto = Kodi's own pycryptodome (Omega 3.12.0, Windows 3.9.4).
- Proof (not committed): a frame sealed by `packages/link` opens in Python with pycryptodome 3.12.0 and 3.9.4; tampered AAD refused; neither has X25519 (arrived in 3.21) → on Kodi 21 pairing is a one-time QR (never the room secret) with 6 digits compared on TV and phone.
- Rejected: Kodi JSON-RPC from the phone (mixed content, unauthenticated LAN control port), local server in the add-on, relay polling. Kodi-as-Jellyfin-client already uses M8b-T2.
- Reviews (code + security) applied: Kodi does ping/pong, election and `CommandGate` like a TS source; Python GCM/nonce rules; connects only while playing/pairing; phone keeps subtitles in a new "follow Kodi" mode.
- Subtitle box: labels on the fullscreen video window (WindowDialog is modal → steals the remote); cues in memory; `setSubtitles` = export → ADR-0016 rules.

## Blockers (needs human)
- Kodi add-on licence (ADR-0018): is a Python Kodi add-on forced to GPL (Kodi is GPL; the official repo rules are on kodi.wiki, unreadable by tools)? Do you want it in the official Kodi repo, or only a zip / own repo? Until you decide, T4 keeps it MIT like the repo. Also: allow the relay origin `kodi-addon://service.lumiglot` and deploy it at T4b.
- OpenSubtitles terms (API + site) could not be read by automated tools (Cloudflare 403, JS-only docs). Until the maintainer reads them in a browser, saving a TV subtitle file is offered ONLY for the user's own uploaded files (ADR-0016). To allow downloaded ones: add "opensubtitles" to `EXPORT_ALLOWED_PROVIDERS` in `apps/pwa/src/export/policy.ts`. Also try `docs/prueba-m8b-t1-tele.md` on a real TV (BOM or not, file name).
- Terms of Prime Video (Conditions of Use + amazon.es not read), Disney+, Max/HBO Max and Filmin (pages unreadable by automated reading) must be read by a person in a browser; until then all four are refused. Decide per service (ADR-0015).

## Notes for next session (max 5 bullets)
- At M8-T7: replace `EXTENSION_PUBLIC_KEY`/`EXTENSION_ID`, add the store origin to the relay and deploy it, change the gecko id from `.invalid` (see PUBLICAR.md).
- Kodi T4a: check first that `websocket-client` (Apache-2.0) still supports Python 3.8 (Kodi 21 Windows); else a small RFC 6455 client on stdlib. HKDF via pycryptodome: room id with empty salt, session keys with the 16-byte session id as salt (as `crypto.ts`).
- Kodi: unknown message types (`film`) are dropped quietly by old PWAs (`codec.ts` unknown-type → `Peer` onRejected). The proof script was not committed: T4a's shared vectors re-confirm it.
- Jellyfin not measured on real TVs; Safari on iPhone not tried with the bridge (Playwright WebKit only).
- Docker e2e runs leave node_modules linked to /work: run `pnpm install --frozen-lockfile` afterwards.
