# ADR-0020: The film catalog, with posters, without a key per person
- Status: proposed (code ready; it starts working when the maintainer sets the relay secret and deploys)
- Date: 2026-12-31

## Context
The catalog screen (rows, genres, search, title pages) must work like Netflix, Stremio or Seerr: open and look. ADR-0002 asks each person for their own TMDB token, which stops most people before the first poster.

- TMDB staff say one developer key may serve all the users of an app; what matters is that it is not public ([forum answer](https://themoviedb.org/talk/665135670786ca6fc2907a03)). A key inside a static site would be public.
- On a server making the requests for everybody, staff recommend a cache, because limits go by IP address ([forum answer](https://www.themoviedb.org/talk/512403ec760ee37257037fdb)).
- The [FAQ](https://developer.themoviedb.org/docs/faq) allows free non-commercial use with attribution (notice and logo).
- The API terms page itself could not be read by automated tools. **A person must read it before the relay is deployed with the key.**

## Decision
1. The relay gains read-only `GET /tmdb/3/…`: search, weekly trends, discover, one film, one series, one season. Paths and parameters are allowlisted; anything else is 404.
2. The project's TMDB token is the Worker secret `TMDB_TOKEN`. It goes only to `api.themoviedb.org`; it is never in the repository, a response or a log. No secret: 503.
3. The app uses the learner's own token directly when there is one (as before); otherwise the relay. If the relay offers no catalog (404, 503), Explore explains how to get a key, as before.
4. Answers are the same for everybody and may be cached: Cloudflare 6 h (best effort), the browser 1 h, app memory 30 min. Nothing about the visitor is sent to TMDB by the relay.
5. Posters are loaded by the browser from `image.tmdb.org` (CSP `img-src`), without referrer. TMDB therefore sees the device's IP address and which pictures it loads.

## Consequences
- The relay holds one secret; ADR-0002's "holds no keys" now applies to users' keys only.
- Origin checks are not authentication: a stranger could use the relay to read the catalog. Bounded by the allowlist and the free plan (100,000 requests a day, shared with subtitles and linked devices).
- Watch shows a row of posters, so opening the app now contacts the relay or TMDB. The relay is told nothing about the learner. The posters in «continue watching» do come from TMDB's image service, so TMDB can tell which pictures (and so which titles) a given IP address loads.
- Subtitles still need the learner's own OpenSubtitles key.
- To do before publishing: the TMDB logo next to the notice (its host was not reachable when this was built).

## Turning it on (maintainer)
1. Read the TMDB API terms and create a token (themoviedb.org → Settings → API → "API read access token").
2. From `apps/relay`, with the token in an uncommitted file as `TMDB_TOKEN=…`: `pnpm run deploy --secrets-file <file>`. Later deploys without the secret set may fail: it is declared in `cloudflare.config.ts`.
