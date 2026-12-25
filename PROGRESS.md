# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M8 in progress. M7c-T7 and M8-T4b done on branch `m8/t4b-popup-polish-first-anchor`, PR open.
  Next: M8-T6 (permissions review).
- Pending HUMAN: M3-T8, M5-T7, M7c-T6, real YouTube/Jellyfin tries, M8-T4 real tab capture (also check the frame timing), M8-T2c frames, M8-T5a with the real phone, M8-T5b.

## Last session (max 5 bullets)
- Link: first anchor of a claim is sent 3 more times (1.5/3.5/7 s); test `first-anchor.test.ts`; sim seed 11→12 in sim.test.ts (loss draws shifted).
- Popup: own-file status text, listening result line persists, sections share `.section` style, phone last.
- Offscreen frame lag = detector pending samples only (`audio/capture-lag.ts`); worklet block NOT subtracted (its last sample is fresh). Needs the real tab-capture try.
- PWA Saved: import panel is a `<details>`; native file input transparent over our button.
- Checks: pnpm verify green; Docker e2e PWA green; ext e2e green (1 flaky modes.spec retry).

## Blockers (needs human)
- None.

## Notes for next session (max 5 bullets)
- A real service-worker stop is untested: Playwright could not stop the extension's worker
  (`stopAllWorkers`, `Target.closeTarget`, serviceworker-internals). Restore path: `storage.session` + `onOwnerChange`.
- The ext e2e config now also builds the PWA and starts the relay (+~1 min); a split into two CI jobs is proposed in the PR.
- At M8-T7 (store): replace `EXTENSION_PUBLIC_KEY`/`EXTENSION_ID` with the dashboard's and add that origin to the relay.
- Generic adapter: a video whose metadata loads after the box is built may report no time (seen in e2e; tests wait for readyState).
- Docker e2e runs leave node_modules linked to /work: run `pnpm install --frozen-lockfile` afterwards.
