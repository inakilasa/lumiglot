# ADR-0011 · Generic <video> adapter, and plain-http sites as optional hosts

Status: accepted (M8-T2b) · Date: 2026-12-24

## Context
The user wants the extension on any site with an ordinary HTML5 `<video>`, including their own
Jellyfin server, which on a home network is usually `http://192.168.x.y:8096` (no TLS, an IP, a port).
The manifest only listed `https://*/*` as an optional host, so the browser could not even ask for such
a site. Many sites also put their player in a cross-origin `<iframe>`.

## Decision
- **Generic adapter, tried last** (`src/services/generic*.ts`). It reads only what the page already
  has: (a) the `<video>`'s text tracks (`textTracks` / `<track>`). A track the page offers but does
  not show is loaded by setting its mode to `"hidden"` (never `"showing"`), and each change is undone
  on turning off unless the page changed it since. (b) The subtitle text Jellyfin's web player draws
  itself (`.videoSubtitles .videoSubtitlesInner`, second language in
  `.videoSecondarySubtitlesInner`), as read in jellyfin-web `src/plugins/htmlVideoPlayer/plugin.js`
  on 2026-12-24 (no code copied). Pictures (PGS, VobSub, ASS drawn on a canvas) are not text: a
  message says so. No subtitle file is fetched, no Jellyfin API is called, no session token is read.
- **`http://*/*` joins `https://*/*` in `optional_host_permissions`.** Nothing changes at install:
  both are optional and still asked one site at a time, from the click in the popup, and given back on
  turning off. Browsers match hosts without ports, so allowing `http://192.168.0.10` covers every port
  on that address (already the case for https; said in the README).
- **Iframes: done in M8-T2c, see ADR-0014** (frame site allowed inside one page, box in the frame).
  Original note: **not in this task.** The overlay runs in the top page only. When there is no usable video
  there but a large iframe, the box says the video is in another site's frame. Reaching into frames
  needs `allFrames`, a permission for the frame's own origin and a way to place the box in the top
  page: split to ROADMAP M8-T2c.

## Why the smallest change
A separate "local network only" pattern list is impossible (match patterns cannot express private
ranges), and asking at install would give every http site. `http://*/*` as optional gives nothing
until the user turns a site on, exactly like https.

## Risks and limits
- A plain-http page can be changed by anyone on the network path. The overlay only reads text from it
  (plain text, size-capped, `textContent` only), and the background answers dictionary/save messages
  only for sites the user turned on, as before. A hostile http page gains nothing it could not do as a
  hostile https page.
- A word saved from an http site can carry a sentence and title written by a network attacker; it is
  stored and shown as plain text only (cleaned, capped), like any page text.
- The overlay script is registered for the host on every port (match patterns have no port), but it
  stops at once unless the page's exact origin, port included, is a site the user turned on, and the
  background answers only such origins.
- Hiding the player's own text uses a constructable stylesheet (`.videoSubtitles` opacity, `video::cue`
  transparent), added only while our box reads a source and removed on turning off.
- DRM: untouched. Only text tracks the page itself exposes are read; nothing about the stream.
- To review again in M8-T6 (permissions review before the stores).
