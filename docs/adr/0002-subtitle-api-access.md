# ADR-0002: Browser access to subtitle APIs
- Status: accepted
- Date: 2026-12-15

## Context
M2-T4 spike: can the PWA call subtitle APIs directly from the browser, or does it need a proxy? Findings on 2026-12-15:

| Provider | Official API | Auth | Browser (CORS) | Quotas | Terms |
|---|---|---|---|---|---|
| OpenSubtitles | REST `api.opensubtitles.com` | per-user API key ("API Consumers" page); optional login JWT for higher quotas | preflight `OPTIONS` answered **403** (with `Access-Control-Allow-Origin: *`); docs also want an app-identifying `User-Agent`, which browsers do not let scripts set | search unlimited; downloads 5/24 h per IP anonymous, more when logged in (10–20 regular, up to 1000 VIP) | confirmed by the maintainer (human) on 2026-12-15: an open-source, non-commercial client may let each user use their own key |
| TMDB (catalog) | REST `api.themoviedb.org/3` | per-user read access token (Bearer) | preflight OK (`Authorization` allowed, `*` origin) | fair use | non-commercial use with attribution ("This product uses the TMDB API but is not endorsed or certified by TMDB"); confirmed by the maintainer |
| SubDL | `api.subdl.com` (key in query string) | API key | unknown | unknown | docs unreachable (403) — **out of scope for now** |
| Podnapisi | no public API found | — | — | — | **out of scope** |

## Decision
1. **Manual upload** stays the always-available provider (M2-T6).
2. **TMDB**: called directly from the browser with the user's token (header only).
3. **OpenSubtitles**: called through **the Lumiglot relay**, a stateless Cloudflare Worker run by the project (maintainer's choice), and self-hostable with the same code. The relay:
   - forwards only to `api.opensubtitles.com` (API paths) and to OpenSubtitles download hosts for links the API returned;
   - holds **no keys**: each user's own key travels in the `Api-Key` header and is never logged or stored;
   - sets the required `User-Agent: Lumiglot v<version>`, strips cookies, caps body size, no redirects followed;
   - allows CORS only from configured origins (GitHub Pages demo + localhost dev);
   - keeps no logs or analytics beyond Cloudflare's platform defaults (no `console.log` of requests, Workers Logs disabled).
4. The relay URL is a user setting with the project relay as default, so anyone can point to their own deployment.
5. Keys always in headers, never in URLs. SubDL/Podnapisi are revisited only with documented, stable terms.

## Consequences
- New app `apps/relay` (Cloudflare Worker) with its own tests; deploying it is a maintainer action.
- Users still need their own OpenSubtitles key; quotas are per user, not shared.
- Subtitles are cached locally only (IndexedDB) for the user's own study; never redistributed by the project.
