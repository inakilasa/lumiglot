# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M8 in progress (M8-T1a, T1b, T2, T2b, T2c, T4 merged; T3 dropped, ADR-0012).
- M8-T5a (browser tab as the source of a linked room) done on branch `m8/t5a-extension-source`, PR open.
  Needs a relay deploy after merge (new origin `chrome-extension://jnnnefjhadaeellfmpclbhnncjoeepgb`).
  Next: M8-T4b (popup polish), M8-T5b (import the extension's saved words into the PWA), M7c-T7.
- Pending HUMAN: M3-T8, M5-T7, M7c-T6, real YouTube/Jellyfin tries, M8-T4 real tab capture, M8-T2c
  frames (`docs/prueba-m8-t2c-marcos.md`), M8-T5a with the real phone (`docs/prueba-m8-t5a-pestana-movil.md`).

## Last session (max 5 bullets)
- Extension: `LinkHost` in the service worker connects only while a tab is shared (keep-alive 20 s,
  Chrome 116+), claims the source with roles `source, screen`, feeds time/cues from the box's frame
  (`overlay/link-feed.ts`), hands phone commands to that frame only; share pinned to tab + site.
- Pairing page `link.html` (QR + short code as shower); secret in the extension's IndexedDB
  (`link/link-store.ts`), never in `storage.local` or page scripts; popup "Tu móvil" section; badge ⇄.
- Relay allows exactly the fixed Chrome id (manifest `key`, public half only); Firefox not supported
  (random origin per install), ADR-0009 addendum.
- PWA: screen mode shows play/pause/±10 s when the source can, saves words when the source is a tab,
  notices name "the browser tab". `LinkDevice.sourceAnchor` added (protocol unchanged).
- Checks: pnpm verify green; Docker e2e extension incl. 2 new link tests (real PWA as phone, local relay).

## Blockers (needs human)
- None.

## Notes for next session (max 5 bullets)
- A real service-worker stop is untested: Playwright could not stop the extension's worker
  (`stopAllWorkers`, `Target.closeTarget`, serviceworker-internals). Restore path: `storage.session` + `onOwnerChange`.
- The ext e2e config now also builds the PWA and starts the relay (+~1 min); a split into two CI jobs is proposed in the PR.
- At M8-T7 (store): replace `EXTENSION_PUBLIC_KEY`/`EXTENSION_ID` with the dashboard's and add that origin to the relay.
- Generic adapter: a video whose metadata loads after the box is built may report no time (seen in e2e; tests wait for readyState).
- Docker e2e runs leave node_modules linked to /work: run `pnpm install --frozen-lockfile` afterwards.
