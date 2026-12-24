# ADR-0013 · Own subtitle file, and finding its offset by listening to the tab (Chrome)

Status: accepted (M8-T4) · Date: 2026-12-24

## Context
Many pages have a plain `<video>` with no subtitle track. The learner often has a matching `.srt`
or `.vtt` of their own, but it may be off by a few seconds (another cut, an intro) or made for
another frame rate (PAL 25 fps vs 23.976). In the extension the page's video clock is known exactly
(`video.currentTime`), unlike the PWA's second screen (ADR-0003), so only the FILE's timing is
unknown.

## Decision
1. **Own file first, no audio.** The popup opens an extension page to pick the file. It is parsed as
   untrusted data: size checked before reading (1 MB), UTF-8 then Windows-1252, the shared parser
   with its limits, at most 5 000 lines, each 1 000 characters, times within 10 h; only plain cues
   are kept (`src/own/own-file.ts`, zod at every message and storage boundary). It is kept in
   `storage.session` for that tab and page only, and removed by "Remove my file", by closing the
   tab, or by going to another page. The box shows its lines on the video's own clock:
   `video = file × scale + offset`. A matching file needs nothing more, and the popup says so.
2. **Fixing it by hand:** −0.5 s / +0.5 s, and "This line is being said now" (pick a line, press it
   when it is heard). Works in every browser.
3. **Fixing it by listening (Chrome only).** Route checked against the current Chrome docs
   (developer.chrome.com, `tabCapture` reference, "Screen capture" how-to and `permissions`
   reference, read 2026-12-24 through Context7):
   - The user presses "Find the offset by listening" in the popup, which they opened with the
     toolbar button: that is the "user invokes the extension" that `tabCapture` requires, and
     `activeTab` makes that tab a valid `targetTabId`. Each press starts one run; nothing starts by
     itself.
   - The service worker calls `tabCapture.getMediaStreamId({ targetTabId })`. Since Chrome 116 a
     stream id got in a service worker can be used in an offscreen document of the extension
     (before 116 it was tied to the calling frame). The id is single-use and expires in seconds.
   - An offscreen document (`offscreen.createDocument`, reason `USER_MEDIA`) opens the stream with
     `getUserMedia({ audio: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId } } })`.
     Capturing mutes the tab, so the document sends the sound straight on to the speakers
     (`AudioContext` destination), unchanged: the user keeps hearing the film.
   - In that document an AudioWorklet feeds the shared speech detector (`@lumiglot/sync`); only
     speech-activity values (0..1 every 20 ms) leave it, to the background and on to that tab's
     page script. The sound itself is never stored, sent, or logged.
   - The page script lays the values on the video's clock (`ActivityRun`, only during steady 1×
     playback; pauses, seeks and other speeds start a new stretch or wait) and runs
     `searchTabOffset`: the activity is aligned with the file's cues at the ratio in use, 1 and
     PAL, with the lock gate of ADR-0003 (`decideLock`). A weak match never moves the subtitles:
     the previous offset stays and the user is told "Offset not found". The ratio for the rest of
     the film comes from two locks at least 5 minutes apart (`fitTwoLocks`).
   - Minimum version: `minimum_chrome_version: "116"` in the Chrome manifest (stream id in the
     offscreen document, `runtime.getContexts`).
4. **Permissions.** `tabCapture` and `offscreen` are `optional_permissions` (the Chrome docs allow
   both as optional), asked at the first press, Chrome build only. No new host permission: the
   page script only runs on sites the user turned on (ADR-0011), and the background also checks
   that before any capture. Chrome's prompt for `tabCapture` names its standard warning ("Read and
   change all your data on all websites"); the note in the popup says what is actually done.
   If the prompt closes the popup, the user presses again (the permission is then granted).
5. **Firefox** has no `tabCapture`: the manifest does not name these permissions, the listening
   button is absent, and the popup says in plain words that this browser cannot listen to a tab
   and points to the manual buttons. File and manual offset work.

## Limits and ways out
- Capture ends: on a lock, after 150 s (page) / 180 s (background hard stop), with the stop button
  (popup or box), when the video stays paused 60 s, when the tab closes, navigates or reloads,
  when a permission is taken back, when the track ends, or when the page has no live session. Every
  way out closes the offscreen document and stops the tracks; a stop pressed while it is still
  starting also leaves nothing open (e2e).
- A visible banner in the box says it is listening, how long, and why it waits (paused, speed not
  1×); it has a stop button.
- Speed other than 1× is not listened to (the banner says "set the speed to 1×"); the map found at
  1× still applies at any speed, because it maps file time to video time.
- Protected media: if the video has `mediaKeys` or the page fires an `encrypted` event, listening is
  not offered and a running one stops, with the reason in plain words. netflix.com is refused
  everywhere (`isRefusedSite`/`siteOrigin`, ADR-0012). No code for any other commercial platform.
- No speech model is bundled or downloaded: only the energy-based detector already in
  `@lumiglot/sync`. Hence it works best on dialogue; long music or silence needs more listening.
- A search may place the window before the file's first moment (listening from the start with an
  early file); found by the e2e and covered by a unit test.

## Accuracy (simulated, not real tabs)
Measured on our own synthetic film (`packages/sync/src/testing`), 5 positions × 4 file timings
(offsets and PAL both ways) × 3 sound profiles, listening like the extension:
`LUMIGLOT_BENCH=1 pnpm vitest run packages/sync/src/tab-offset.test.ts -t bench`.

| profile | true ratio | true offset (ms) | runs | locked | wrong (> 500 ms) | wrong ratio | median error (ms) | p90 error (ms) | worst error 10 min later (ms) | median lock after (s) | median search (ms) | max search (ms) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 01-quiet-room | 1.0000 | 2400 | 5 | 5 | 0 | 0 | 40 | 120 | 120 | 30 | 18 | 26 |
| 01-quiet-room | 1.0000 | -41700 | 5 | 5 | 0 | 0 | 40 | 120 | 120 | 30 | 16 | 26 |
| 01-quiet-room | 1.0427 | 1000 | 5 | 5 | 0 | 0 | 20 | 120 | 120 | 30 | 18 | 25 |
| 01-quiet-room | 0.9590 | -3000 | 5 | 5 | 0 | 0 | 40 | 120 | 120 | 30 | 16 | 26 |
| 02-noisy-room | 1.0000 | 2400 | 5 | 5 | 0 | 0 | 140 | 200 | 200 | 30 | 18 | 22 |
| 02-noisy-room | 1.0000 | -41700 | 5 | 5 | 0 | 0 | 140 | 200 | 200 | 30 | 18 | 21 |
| 02-noisy-room | 1.0427 | 1000 | 5 | 5 | 0 | 1 | 140 | 426 | 25002 | 30 | 17 | 26 |
| 02-noisy-room | 0.9590 | -3000 | 5 | 5 | 1 | 2 | 180 | 909 | 26535 | 30 | 17 | 26 |
| 03-music-bed | 1.0000 | 2400 | 5 | 5 | 0 | 0 | 80 | 100 | 100 | 30 | 18 | 26 |
| 03-music-bed | 1.0000 | -41700 | 5 | 5 | 0 | 0 | 80 | 100 | 100 | 30 | 18 | 26 |
| 03-music-bed | 1.0427 | 1000 | 5 | 5 | 0 | 0 | 80 | 100 | 100 | 45 | 18 | 25 |
| 03-music-bed | 0.9590 | -3000 | 5 | 5 | 1 | 1 | 100 | 559 | 26184 | 45 | 18 | 26 |

Read honestly: every run locked; 2 of 60 locked more than 0.5 s off and 4 of 60 picked the wrong
frame-rate ratio, all with a PAL ratio in a noisy room or under music (the error then grows to
~25 s ten minutes later, until a second lock far away corrects the ratio). A plain offset at 1×
(the common case) never locked wrong. A wrong ratio only happened when the true ratio was a PAL one, so
the map is then no worse than not trying ratios at all; listening again later, 5+ minutes away,
measures the ratio from two locks. Search time is per checkpoint on this machine (Node, x86).

The always-on test requires no wrong lock (error > 500 ms) on the grid. The extension e2e (fake
microphone playing our synthetic speech, exact start time known) found 3.8 s for a true 3.81 s.
Real tab capture was **not** tested automatically: a test cannot press the toolbar button.
