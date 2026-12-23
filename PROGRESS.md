# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M8 in progress. M8-T1a, T1b merged. M8-T2 (YouTube adapter) PR open on m8/t2-youtube-adapter.
- Next task: M8-T2b (generic HTML5 video adapter) or T3 (Netflix). Pending HUMAN: M3-T8, M5-T7, M7c-T6; optional M7c-T4b.
- Branch: m8/t2-youtube-adapter

## Last session (max 5 bullets)
- YouTube adapter reads the captions the player draws on screen (ADR-0010: sources, date, limits). No page-world script, no new permission, no network.
- Overlay core change (said in the PR): optional `AdapterSession.notice()` so an adapter can say "captions off / none / live"; shown by the presenter when there is no line. `layer.ts` now keeps clicks/keys inside the box from reaching the page (player shortcuts in full screen).
- Fixture `test-page/youtube.html` (served at /watch, /feed, /shorts/*) + `e2e-ext/youtube.spec.ts`; unit tests for track, session (SPA, ads, seek, cleanup).
- Real youtube.com smoke: loaded, but a consent page ("Before you continue to YouTube") covered the page; not clicked or worked around. NOT verified on the real site.
- Reviews done (code + security); fixes applied.

## Blockers (needs human)

## Notes for next session (max 5 bullets)
- Real-site check still owed: YouTube's class names (`.caption-window`, `ytp-caption-window-rollup`, `.ytp-subtitles-button`, `ad-showing`, `.ytp-time-display.ytp-live`) are from memory of today's DOM; the human should try it on a PC (steps in the PR).
- Only lines already seen are known (no look-ahead); no second-language track on this route.
- One e2e (three modes on YouTube page) was flaky once, passed on retry.
- Docker e2e runs leave node_modules linked to /work: run `pnpm install --frozen-lockfile` afterwards.
