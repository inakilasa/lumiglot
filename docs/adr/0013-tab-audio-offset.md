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
     PAL, with a stricter lock gate than ADR-0003's (below). A weak match never moves the subtitles:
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
  The check covers every audio and video element of the top page. A protected player inside
  ANOTHER site's frame cannot be seen from the top page (the overlay does not run in frames, M8-T2c);
  tab capture would then hear it too. **Closed in M8-T2c (ADR-0014):** before and during listening
  every frame must be looked at (frame census) and none may hold protected media; otherwise the
  popup says why and nothing is heard.
- No speech model is bundled or downloaded: only the energy-based detector already in
  `@lumiglot/sync`. Hence it works best on dialogue; long music or silence needs more listening.

## Lock gate for the extension
ADR-0003's gate locks on envelope margin alone (0.05 for a peak seen at two checkpoints) because the
PWA can ask a speech model to settle doubtful peaks. The extension has no speech model. With that
gate, in the simulation below, a file of ANOTHER film and a short file of ANOTHER part of the same
film locked a wrong offset in 60 of 60 runs each (and the e2e showed it: −48.7 s for a wrong file).
`searchTabOffset` therefore has its own gate: margin ≥ 0.25 over the best rival at every checkpoint
and envelope score ≥ 0.8. Chosen from a sweep on the synthetic film (0.6/0.2 still let 16 of 120
wrong files lock; 0.85 lost 13 of 60 true files). Caveat: chosen and checked on the same synthetic
material; real films may need a different value, and the always-on tests guard both sides.

Two more bugs found by the e2e and fixed with tests: the search refused a window starting before the
file's first moment (listening from the start with an early file locked at −39.9 s instead of
+3.8 s), and after 60 s of listening the checkpoints stopped (the activity keeps only the newest
60 s and its length was used as "time heard").

## Accuracy (simulated, not real tabs)
Measured on our own synthetic film (`packages/sync/src/testing`), 5 positions × 4 file timings
(offsets and PAL both ways) × 3 sound profiles, listening like the extension (up to 150 s):
`LUMIGLOT_BENCH=1 pnpm vitest run packages/sync/src/tab-offset.test.ts -t bench`.

| profile | true ratio | true offset (ms) | runs | locked | wrong (> 500 ms) | wrong ratio | median error (ms) | p90 error (ms) | worst error 10 min later (ms) | median lock after (s) | median search (ms) | max search (ms) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 01-quiet-room | 1.0000 | 2400 | 5 | 5 | 0 | 0 | 20 | 120 | 120 | 45 | 19 | 27 |
| 01-quiet-room | 1.0000 | -41700 | 5 | 5 | 0 | 0 | 20 | 120 | 120 | 45 | 18 | 30 |
| 01-quiet-room | 1.0427 | 1000 | 5 | 5 | 0 | 0 | 20 | 120 | 120 | 45 | 18 | 26 |
| 01-quiet-room | 0.9590 | -3000 | 5 | 5 | 0 | 0 | 20 | 120 | 120 | 45 | 18 | 26 |
| 02-noisy-room | 1.0000 | 2400 | 5 | 5 | 0 | 0 | 140 | 200 | 200 | 45 | 18 | 26 |
| 02-noisy-room | 1.0000 | -41700 | 5 | 5 | 0 | 0 | 140 | 200 | 200 | 45 | 18 | 26 |
| 02-noisy-room | 1.0427 | 1000 | 5 | 5 | 0 | 0 | 140 | 200 | 200 | 45 | 18 | 26 |
| 02-noisy-room | 0.9590 | -3000 | 5 | 5 | 0 | 0 | 140 | 200 | 200 | 45 | 18 | 26 |
| 03-music-bed | 1.0000 | 2400 | 5 | 5 | 0 | 0 | 60 | 160 | 160 | 45 | 25 | 26 |
| 03-music-bed | 1.0000 | -41700 | 5 | 5 | 0 | 0 | 60 | 160 | 160 | 45 | 25 | 26 |
| 03-music-bed | 1.0427 | 1000 | 5 | 5 | 0 | 0 | 60 | 160 | 160 | 45 | 24 | 26 |
| 03-music-bed | 0.9590 | -3000 | 5 | 5 | 0 | 0 | 60 | 160 | 160 | 45 | 25 | 26 |

Every run locked, none more than 0.2 s off, the right ratio every time; the lock comes after 45 s
of dialogue (median). Wrong files (another film; another part of the film), 120 runs in the sweep:
none locked, they end with "Offset not found" and the old offset stays (always-on test:
`never locks a file of another film or of another part of this one`). Search time is per
checkpoint on this machine (Node, x86), not a phone or a slow laptop.

The extension e2e (fake microphone playing our synthetic speech, its exact start time known) found
3.8 s for a true 3.81 s. Real tab capture was **not** tested automatically: a test cannot press the
toolbar button.
