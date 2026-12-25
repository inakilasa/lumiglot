# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M8 in progress (M8-T1a, T1b, T2, T2b, T4 merged; T3 dropped, ADR-0012).
- M8-T2c (videos in cross-origin frames, ADR-0014) done on branch `m8/t2c-iframes`, PR open. Next: M8-T4b (popup polish), M7c-T7 (lost first anchor).
- Pending HUMAN: M3-T8, M5-T7, M7c-T6, real YouTube/Jellyfin tries, M8-T4 real tab capture (`docs/prueba-m8-t4-escuchar-pestana.md`), M8-T2c real permission prompt and real sites (`docs/prueba-m8-t2c-marcos.md`).

## Last session (max 5 bullets)
- Frames: the popup names the frame's site and asks for it only after a press; stored narrowly as `site:<page>.frames[<frame>]`; the frame script asks the background (tab's page from `sender.tab.url`), refused elsewhere; page off forgets its frames; permission given back when unused.
- Box lives inside the frame; `BoxOwners` + ports (`box-ports.ts`) keep one box per tab (top with video > frame with video > top notice); popup/listening messages go to that frame id only; frames talk only while their port is accepted (ancestor chain checked: page at the end, no refused or unallowed site between).
- Listening: frame census (`executeScript allFrames`, walks shadow roots, fails closed) before and every 4 s; any unseen or protected frame refuses with a plain reason. Closes the ADR-0013 limit.
- Fixed on the way: `#own {display:grid}` beat `[hidden]` (own section never hid). Embedded YouTube: not supported (generic adapter only in frames).
- Checks: pnpm verify green; Docker e2e extension 47 passed (8 shots skipped), 5.9 min; PWA e2e not run (no shared package changed).

## Blockers (needs human)
- None.

## Notes for next session (max 5 bullets)
- The real permission prompt for a frame's site is untested (e2e build holds 127.0.0.1 and localhost); the popup-closed-by-prompt path is unit-tested only (`pendingframe:` note).
- The frame census may refuse listening on most real pages with ad frames: see what the maintainer reports (step 7 of the test doc); `webNavigation.getAllFrames` is the alternative (new permission).
- Firefox frames are not in any e2e; Firefox < 148 has no `ancestorOrigins`, so only direct child frames run there.
- Docker e2e runs leave node_modules linked to /work: run `pnpm install --frozen-lockfile` afterwards.
- Videos inside shadow roots are still not looked for by the adapters (the census does look there).
