# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M8 in progress (M8-T1a, T1b, T2, T2b merged; T3 dropped, ADR-0012).
- M8-T4 (own subtitle file + tab-audio offset, ADR-0013) done on branch `m8/t4-tab-audio`, PR open. Next: M8-T2c (iframes), M8-T4b (small popup polish), M7c-T7 (lost first anchor).
- Pending HUMAN: M3-T8, M5-T7, M7c-T6, trying the extension on real YouTube and Jellyfin, and M8-T4 with real tab capture (`docs/prueba-m8-t4-escuchar-pestana.md`).

## Last session (max 5 bullets)
- M8-T4: own file (1 MB / 5000 lines, zod, textContent), ±0.5 s, "this line is being said now"; Chrome: optional tabCapture+offscreen, Chrome 116+, capture only after a popup press, sound played back, only speech values leave the offscreen document; every way out closes it (unit + e2e).
- The e2e found 3 sync bugs, all fixed with tests: window before the file's 0 refused (wrong lock −39.9 s), checkpoints stopped after 60 s, and the margin-only gate locked every wrong file. New tab gate (margin 0.25, score 0.8): sim 60/60 true files within 0.21 s, 0/120 wrong files. Tuned on the synthetic film only.
- Review fixes: same wall clock (Date.now) in page and offscreen doc (sleep drift), seek edge in VideoClock, one start at a time, capture closed even after a permission is removed, no microphone path in real builds, DRM check on every media element.
- packages/link sim deterministic: frames drawn after each event in a fixed order (sim.test 7/30 fails -> 0/30 with delayed WebCrypto). Lost first anchor -> ROADMAP M7c-T7.
- Checks: pnpm verify green; Docker e2e extension 42 passed (6 shots skipped), PWA 80 passed (15 skipped).

## Blockers (needs human)
- None.

## Notes for next session (max 5 bullets)
- Real tabCapture never ran in a test (needs a toolbar press): the e2e uses a fake microphone (`__FAKE_CAPTURE__`, e2e build only). The first real try decides if the gate values hold on real films.
- A protected player inside another site's iframe is not seen (ADR-0013 limits); to close with M8-T2c or M8-T6.
- If Chrome's permission prompt closes the popup at the first press, the user presses again (said in the test steps; not seen in a test).
- Docker e2e runs leave node_modules linked to /work: run `pnpm install --frozen-lockfile` afterwards.
- Videos inside shadow roots are not looked for (only `document.querySelectorAll("video")`).
