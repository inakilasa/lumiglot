# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M8 in progress (M8-T1a, T1b, T2, T2b merged).
- M8-T3 (Netflix) DROPPED by the maintainer (ADR-0012); the extension refuses netflix.com. Next task: M8-T4 (tab-audio sync), then M8-T2c (iframes). Pending HUMAN: M3-T8, M5-T7, M7c-T6, trying the extension on real YouTube and Jellyfin.
- Branch: m8/t3-block-netflix

## Last session (max 5 bullets)
- Generic `<video>` adapter, tried last: `services/generic.ts` + `generic-watcher.ts` (one 150 ms poll), `generic-tracks.ts` (track choice, plain cue text), `generic-video.ts` (film choice), `track-modes.ts` (disabled->hidden only, exact restore), `player-dom.ts` (Jellyfin's `.videoSubtitles` text, canvas = unreadable, iframe notice), `page-style.ts` (shared with YouTube).
- `http://*/*` added as OPTIONAL host only (ADR-0011): home Jellyfin over http with IP/port; still asked per site from the popup.
- New notices es/en: inFrame, unreadable (PGS/ASS), noSubtitles. Controller re-observes a swapped video and passes the learner's language to the adapter.
- Local fixtures generic.html, swap.html, jellyfin.html, frame.html; e2e generic.spec.ts; shots generic-shots.spec.ts.
- Point 9: confirmed the local relay refused the 31st connection attempt a minute (all e2e share one client); only the e2e dev server (`vite serve` + LUMIGLOT_E2E_RELAY=1) now allows 1000; deploy builds keep 30. Full PWA e2e green, no "Cannot reach".

## Blockers (needs human)
- None.

## Notes for next session (max 5 bullets)
- T2b never tried on a real Jellyfin: Jellyfin's OSD may cover the usual box place (drag once), and its native-track path ("manualTrack", lang "und") is only covered by the generic track route + language guess.
- Generic e2e Jellyfin test was flaky once in one full run (passed on retry, 24 repeats green afterwards); cause not found.
- Videos inside shadow roots are not looked for (only `document.querySelectorAll("video")`).
- Docker e2e runs leave node_modules linked to /work: run `pnpm install --frozen-lockfile` afterwards.
