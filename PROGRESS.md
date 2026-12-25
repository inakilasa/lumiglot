# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M8 in progress. M7c-T8 (one-sided liveness) done on branch `m7c/t8-one-sided-liveness`, PR open.
  Next: M8-T6 (permissions review).
- Pending HUMAN: M3-T8, M5-T7, M7c-T6, real YouTube/Jellyfin tries, M8-T4 real tab capture (also check the frame timing), M8-T2c frames, M8-T5a with the real phone, M8-T5b.

## Last session (max 5 bullets)
- Link: a pinged peer that never answered since it became live gets our proof again (addressed hello `live: false`) + pings to it alone; backoff per target 3 s → 60 s, max 8 tries; its own first pong ends it (`ClockPinger.stalled`, `LinkPeer.reprove`).
- `LinkFacts.unansweredMs`; PWA snapshot `quiet` after 15 s → "waiting" texts instead of "working"/"a screen follows".
- Remote without a clock now says `clock-unknown`, not `not-supported` (caps from the source's latest anchor).
- Sim "remote pause and seek" seeds 1–60: 4 → 3 failures (47 fixed; 11, 18, 45 known); seeds 22/31 had a hidden deaf iPad, fixed too.
- Checks: pnpm verify green; Docker e2e PWA + ext (see PR).

## Blockers (needs human)
- None.

## Notes for next session (max 5 bullets)
- The sim scenario test skips null film-time samples: a follower with no film time passes unnoticed (that hid seeds 22/31). Consider asserting samples > 0 per follower.
- Not fixed: both sides missing each other's challenge waits for the source's next frame (≤ 30 s).
- A real service-worker stop is untested (Playwright could not stop the extension's worker). Restore path: `storage.session` + `onOwnerChange`.
- At M8-T7 (store): replace `EXTENSION_PUBLIC_KEY`/`EXTENSION_ID` with the dashboard's and add that origin to the relay.
- Docker e2e runs leave node_modules linked to /work: run `pnpm install --frozen-lockfile` afterwards.
