# ADR-0010 · YouTube captions: read what the player shows

Status: accepted (M8-T2) · Date: 2026-12-23

## Context
The extension needs the caption lines, with times, of the video playing in the user's own YouTube tab.

## What was found (2026-12-23)
- Official API: `captions.download` "requires permission to edit the video's captions" (scopes `youtubepartner` or `youtube.force-ssl`), so it is for the video's owner, not for a viewer. Source: https://developers.google.com/youtube/v3/docs/captions/download
- The player's own caption requests (timedtext) need a PO Token for the `web` client ("Subs, GVS"); the token is bound to the session or the video and expires. Fetching a track ourselves would mean producing or replaying such a token. Source: https://github.com/yt-dlp/yt-dlp/wiki/PO-Token-Guide
- YouTube's terms (https://www.youtube.com/t/terms, Spanish text of 29 Nov 2023 was the one read) forbid automated access (robots, scrapers), bypassing security features, and downloading content except as the service permits. They allow personal, non-commercial viewing. They do not mention browser extensions. This is a reading, not legal advice.

## Decision
Route: **the captions the player draws on screen**, read from the DOM of the user's tab (`.ytp-caption-window-container .caption-window`, state of `.ytp-subtitles-button`, `#movie_player.ad-showing`). Timed with the video clock at the moment a line appears.

Not done, on purpose: forging or replaying tokens, fetching timedtext ourselves, wrapping the page's `fetch`/XHR from a page-world script to read the player's responses, downloading any stream, sending anything to a server. No page-world (MAIN) script exists in this adapter, so there is no new exposure to a hostile page; the adapter only reads text and attributes (`textContent`), cleans them (control and bidi characters, size caps) and never makes HTML from them.

Terms: this route does not access the Service by any means other than the user's own browser tab, does not circumvent anything and downloads nothing. No doubt blocking the task was found; if the maintainer reads the terms differently, the adapter can be switched off by removing it from `registry.ts`.

## Consequences (limits, said plainly)
- Only lines the user has seen are known: the first time through a film there is no look-ahead, and seeking forward over unseen parts shows nothing until they play. Seeking back over seen parts works.
- The player's captions must be on (CC). If they are off, or the video has none, the box says so (es/en) instead of staying empty.
- No second-language track: one track is on screen at a time, so `nativeCues()` is absent and "Original + my language" shows the existing "no subtitles in your language" notice. Hard-words mode works (it only needs the original line).
- The caption language is guessed from the words seen (en, es, fr, de, it, pt; "en" when unclear): the page shows no language code to an extension without page-world code.
- Auto-generated (rolling) captions: one line is kept as one growing cue, scrolled lines are not repeated, and the box shows the newest line (like the player does, word by word).
- Live streams: not supported; a short message is shown and YouTube's own captions stay visible.
- YouTube's own caption text is hidden (opacity) only while the box is presenting a film's lines, via a constructable stylesheet that is removed on turning off.
- DOM class names are YouTube's and can change; the e2e fixture imitates today's structure, and only a smoke check on the real site (see the PR) tells if it still matches.
