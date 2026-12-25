# ADR-0016: Exporting subtitle files for a TV (terms reading and file conventions)
- Status: accepted
- Date: 2026-12-25

This is a reading by non-lawyers, not legal advice. The maintainer should confirm it (see PROGRESS "Blockers").

## Context
M8b-T1 lets the user save from the PWA a `.srt` made from the subtitles they use (two languages, or only hard words) and put it next to the film on a TV, Jellyfin, Kodi or VLC. The file is saved on the user's device only; nothing is uploaded or shared.

## What the provider's terms say (read 2026-12-25)
Pages tried, all from an automated client:
- `https://www.opensubtitles.com/en/disclaimer`, `/en/terms`, `/en/legal`, `https://www.opensubtitles.org/en/disclaimer`: HTTP 403 / 401 (bot check, "Just a moment..." and "Making sure you're not a bot!"). **Not read.**
- `https://opensubtitles.stoplight.io/docs/opensubtitles-api`: 404; the "Getting started" page (`.../e3750fd63a100-getting-started`) loads only a JavaScript shell with no readable text. **Not read.** `https://docs.opensubtitles.com` does not resolve.
- Only an archived copy was readable: `https://web.archive.org/web/2025/https://www.opensubtitles.com/en/disclaimer` redirects to the snapshot **of 2008-09-28** of the old site, `https://web.archive.org/web/20080928011919/http://www.opensubtitles.org/en/disclaimer` ("495790 subtitles" in its header). It is 18 years old and not the current text. Verbatim (checked twice against the saved page; the odd wording is the page's own): "we only offer files that we believe we are free to redistribute", "Commercial use prohibited." and "These documents may not be freely distributed and used for non-commercial, scientific and educational purposes." The last sentence reads as a likely typo for "may be freely distributed", but we do not rely on a guess: it says nothing clear about saving a copy or changing it for personal use.

## Decision
- The current terms could not be read, so it is **unclear**. Export is therefore allowed **only for the user's own uploaded subtitle files** (provider `manual`). For a track downloaded from OpenSubtitles the UI says plainly that saving a file is not offered and why.
- Listed under PROGRESS "Blockers": the maintainer reads the OpenSubtitles API terms and site terms in a browser and decides whether to allow it for downloaded tracks. Enabling it is one constant (`EXPORT_ALLOWED_PROVIDERS` in `apps/pwa/src/export/policy.ts`).
- Nothing is uploaded or shared by this feature in any case.

## File conventions (official docs read the same day)
- Jellyfin (`jellyfin.org` docs, `docs/general/server/media/_video-external-streams.md`): "External Subtitles and audio tracks can be added with file suffixes." Example `Film.en.sdh.srt` next to `Film.mkv`; "A file can have multiple flags, separated with `.`"; "Any arbitrary text not parsable to a language or flag will be combined and used as the title of the stream".
- Kodi (`https://kodi.wiki/view/Subtitles`): "The subtitle and video files must have the same name"; for several languages "rename the subtitle files as <movie name>.<language>.<subtitle extension>" and "The language piece can be an ISO 639-1 or ISO 639-2 code, a BCP 47 tag (with - characters replaced with _) or the English name of a language."
- VLC (`https://wiki.videolan.org/Subtitles`): "give those external subtitles files the same name that your movie"; its table lists SubRip (`*.srt`) with encoding "Informally Unicode".
- Not found in any official text read: whether a UTF-8 BOM helps or hurts. VLC, Jellyfin and Kodi pages say nothing about it (the Jellyfin codec page and the Kodi page were read for it). **Decision: UTF-8 without BOM** (the plain, most common form; a BOM can show as stray characters in simple players). Not tested on a real TV: `docs/prueba-m8b-t1-tele.md` asks the maintainer to try.
- Name suggested: `<title>.<lang>.srt` (title and language sanitised: no path separators or reserved characters `<>:"/\|?*`, no control characters, no leading dots, at most 80 characters for the title). The user must rename the base name to the film file's name.

## Format choices
- SRT, UTF-8, `\n` line ends. ASS left out: the only gain would be colouring the hard words, and styling support differs between TVs and apps (not checked), which is not worth the code and the risk.
- Per cue: at most 42 characters per line (the usual broadcast limit, readable from a sofa). At most 4 lines (2 + 2, the usual dual layout) when the cue carries the original with a translation or hints; 3 for a cue with hints only.
- A viewer never sees a translation or a meaning without its original, nor later than it. When original + translation do not fit in 4 lines, both are cut in the same number of pieces (at punctuation when possible) and part i shows piece i of each, with time shared by the length of the original. Hints go in the part whose original piece holds the word, compacted on a line with " · ", at most 2 meanings per word when a cue has several words; if they still do not fit the cue is split first (up to 3 pieces), then the last hints are dropped. Meanings equal to the word itself or its lemma are left out (`shortGloss`).
- About 17 characters per second is the reading speed targeted: a cue is extended up to the next cue (never overlapping, never shortened) when it would be shown for less.
