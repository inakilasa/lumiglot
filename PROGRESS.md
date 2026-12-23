# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M7c in progress. T1–T5a merged. M7c-T5b (remote refinements) PR open on m7c/t5b-remote-refinements. T4's relay change (goodbye forwarding) still needs a deploy; T5a/T5b need NO relay change and no protocol change.
- Next task: M7c-T4b (short code) or the human T6 test: `docs/prueba-t6-pantalla-y-mando.md` (updated for T5b). Maintainer test on the iPhone 13 (T10 model offer) still pending, before M8.
- Branch: m7c/t5b-remote-refinements

## Last session (max 5 bullets)
- Phone: `RecentLines` (last 5 lines, newest at the bottom, open by default when linked, still while a finger is down + 4 s, tap a word → panel → saved with ITS cue, hidden in the black view). Screen: fitted, centred text (`useFitText`, binary search of `--fit`), own size `display.screenFontScale` (optional in the profile schema; phone size untouched), nav/title/hints below the lines (`.screen-first`).
- False alarm: `onSourceChange` refreshes the snapshot (also fired when the announced film changes, in device.ts); `LinkSnapshot.sourceLeft` is true only after a source was there. Too-large film: `provideCues` returns false and serves one refusal chunk every receiver already rejects ("bad-cue") → screen says so; phone says so (`link.remote.tooLarge`). Phone says the screen waits too while held.
- Tabs: `TabCoordinator` (link-tab.ts): "Use it here" steals the Web Lock (button only), the loser waits without taking it back, a hidden tab never queues and yields after 30 s hidden only if a visible tab waits. `link-service.ts` split (`link-snapshot.ts`).
- Tests: unit (snapshot timing, sourceLeft, tabs with FakeLock, refusal, fit-size, recent-lines) + e2e `remote-refinements.spec.ts` (two contexts, local workerd) + Spanish shots (SHOTS_DIR). Flake seen: the pairing step of "big text fits" under parallel load (passes on retry).
- Reviews done (code + security): fixed list holding while a finger stays down, open state follows linked, stolen-lock null result, a11y nits.

## Blockers (needs human)

## Decisions taken
- ADR-0001..0009 as before; ADR-0009 has an addendum for T5a (optional fields, per-screen subtitle mode, one tab per device).

## Human to-do (skipped, later tasks continue)
- M7c-T6: follow `docs/prueba-t6-pantalla-y-mando.md` with iPhone 13 + iPad + TV, send the link report.
- T10 / M7b-T3 / M3-T8 / M5-T1,T2 / .apkg import / before v1.0 token rotation: unchanged (see git history of this file).

## Notes for next session (max 5 bullets)
- Not verified on a real iPhone/iPad. Known limits: a hidden iOS page is suspended; subtitle mode and size are per device; screens never save words; the refusal marker relies on receivers rejecting `e<s` as bad-cue.
- `asr-runtime.ts`, `device.ts` (299), `link-service.ts` (299) are at the file-size limit: split before growing.
