# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M7c in progress. T1–T4 merged. M7c-T5a (screen mode, phone as source) PR open on m7c/t5-screen-and-remote. T4's relay change (goodbye forwarding) still needs a deploy; T5a needs NO relay change.
- Next task: M7c-T5b (remote refinements, see ROADMAP) or M7c-T4b (short code). Then the human T6 test: `docs/prueba-t6-pantalla-y-mando.md`. Maintainer test on the iPhone 13 (T10 model offer) still pending, before M8.
- Branch: m7c/t5-screen-and-remote

## Last session (max 5 bullets)
- packages/link: optional `WireCue.n` (native line) and `anchor.held`; `LinkDevice.setScreen/held/film/facts`; `CueLink` (only screens ask; chunks paced 4 per tick); `AnchorPublisher`, `RemoteCommands`, `linkFacts` split out of device.ts (300 lines, split again before growing).
- PWA: `useLinkSource` (paired phone with a known clock claims the source, no controls), lazy `ScreenModeScreen` (own subtitle mode, look-up only, memory only, manual black view, wake lock, calm notices), `FilmBanner`, `LinkStatusLine`, link report in diagnostics, Web Lock one tab per device (`link-tab.ts`), stale-tab guard before writing the link.
- Tests: unit (sim + service + notices), e2e with two contexts through local workerd (both languages, pause, jump, tap/save, hold, cut socket, black view, unpaired), listen spec (identify again holds the screen), Spanish side-by-side shots (SHOTS_DIR). Prod relay manual run: tablet follows the phone's line changes ~72 ms later (same machine, NOT a real-device number).
- Bundle: main +7.7 kB (+2.5 gz), link-boot +3.6 kB, new lazy ScreenModeScreen 3.8 kB (1.6 gz).
- Reviews done (code + security): fixed held-after-loss, old film cues, source claiming while in screen mode, stale device, stale-tab write-back, unhandled lock grant, partial track kept.

## Blockers (needs human)

## Decisions taken
- ADR-0001..0009 as before; ADR-0009 has an addendum for T5a (optional fields, per-screen subtitle mode, one tab per device).

## Human to-do (skipped, later tasks continue)
- M7c-T6: follow `docs/prueba-t6-pantalla-y-mando.md` with iPhone 13 + iPad + TV, send the link report.
- T10 / M7b-T3 / M3-T8 / M5-T1,T2 / .apkg import / before v1.0 token rotation: unchanged (see git history of this file).

## Notes for next session (max 5 bullets)
- T5b: last-lines list on the phone, "use it here" for a second tab (a hidden tab keeps the Web Lock), default larger text on a screen, hint when a film is too large to send (provideCues failure is silent), roles in hello are overwritten not merged.
- Known limits: a hidden iOS page is suspended (the screen says so); the subtitle mode is per device; screens never save words.
- `asr-runtime.ts`, `device.ts`, `link-service.ts` are at the file-size limit.
