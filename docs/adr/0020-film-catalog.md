# ADR-0020: The film catalog, with posters
- Status: accepted
- Date: 2026-12-31

## Context
Choosing a film should feel like Netflix, Stremio or Seerr: rows, genres, a search and a page per title. ADR-0002 already allows TMDB from the browser with each person's own token.

## Decision
1. Everything comes from TMDB (trending, discover, search, details, seasons), directly, with the learner's own token. Without one, Watch shows no posters and Explore explains how to get it.
2. Pages are kept in memory for 30 minutes, nothing on disk.
3. Posters and stills load from `image.tmdb.org` (CSP `img-src`), addressed only by a validated file name, without referrer. A remembered film keeps its poster's file name; one saved without it (before the catalog) asks TMDB for its details, at most once per app session, only when it is on screen and a key is saved. An own subtitle file is never looked up: its name stays on the device.

## Alternative turned down
A project-wide token held by the relay, so nobody needs a key. The maintainer chose to keep one key per person (2026-12-31): the relay keeps holding no keys.

## Consequences
- With a key saved, opening Watch contacts TMDB. TMDB sees the device's IP address and which posters it loads, those of the watch history included; the lookups for titles saved without a poster carry the person's own token.
- TMDB asks for its logo as well as the notice; only the notice is shown so far.
