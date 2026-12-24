# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M8 in progress (M8-T1a, T1b, T2, T2b merged).
- M8-T3 (Netflix) DROPPED by the maintainer (ADR-0012); the extension refuses netflix.com. Next task: M8-T4 (tab-audio sync), then M8-T2c (iframes). Pending HUMAN: M3-T8, M5-T7, M7c-T6, trying the extension on real YouTube and Jellyfin.
- Branch: m7d/t2-history (M7d-T2 done, PR open)

## Last session (max 5 bullets)
- M7d-T2: history of watched titles. Core: `storage/history-schema.ts` + `history.ts` (Dexie v2 table `history`, 200 max, record/list/savePosition/remove/restore/clear, backup field optional). PWA: `src/history/` (list on Watch top and a short one on Home, one-tap resume from IndexedDB only, position offered only if real, next episode via TMDB through the normal auto pick, remove+undo, clear with confirmation; subtitles are kept on delete).
- First commit split `useSubtitleSearch` into `search-state/steps/auto.ts` (no behaviour change).
- Position written on pause, on a jump, every 30 s while playing, on page hide, and when another film opens; never per tick. "Change subtitles" keeps it.
- e2e `history.spec.ts` (resume with no request to any other origin, reload, position, series next/missing, delete, 340/390 px long title) and `m7d-t2-shots.spec.ts`.
- Not done: posters (no allowed image source), history from an own file with no catalog title is stored/tested in core but no screen path creates it today.

## Blockers (needs human)
- None.

## Notes for next session (max 5 bullets)
- T2b never tried on a real Jellyfin: Jellyfin's OSD may cover the usual box place (drag once), and its native-track path ("manualTrack", lang "und") is only covered by the generic track route + language guess.
- Generic e2e Jellyfin test was flaky once in one full run (passed on retry, 24 repeats green afterwards); cause not found.
- Videos inside shadow roots are not looked for (only `document.querySelectorAll("video")`).
- Docker e2e runs leave node_modules linked to /work: run `pnpm install --frozen-lockfile` afterwards.
