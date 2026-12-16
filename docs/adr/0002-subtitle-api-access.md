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
   - forwards only `GET subtitles`, `POST download`, `POST login`, `GET infos/user` to `api.opensubtitles.com` (POST bodies validated), and `GET` of download links on OpenSubtitles https hosts (≤ 2 redirects, each re-checked);
   - holds **no keys**: each user's own key (`Api-Key`) and optional login token (`Authorization: Bearer`) are forwarded to the API host only, never to download hosts, never logged or stored; subrequests use `cache: "no-store"`;
   - login passes through the relay so each user gets their own download quota (anonymous downloads are counted per IP, and all relay users share the Worker's IPs);
   - sets the required `User-Agent: Lumiglot v<version>`, strips cookies, caps body size, no redirects followed;
   - allows CORS only from configured origins (GitHub Pages demo + localhost dev);
   - keeps no logs or analytics beyond Cloudflare's platform defaults (no `console.log` of requests, Workers Logs disabled).
4. The relay URL is a build-time setting (`DEFAULT_RELAY_URL` + CSP `connect-src`), so self-hosters fork, deploy their relay and rebuild; it is not editable at runtime, which keeps the CSP strict.
5. Keys always in headers, never in URLs. SubDL/Podnapisi are revisited only with documented, stable terms.

## Consequences
- New app `apps/relay` (Cloudflare Worker) with its own tests; deploying it is a maintainer action.
- Users still need their own OpenSubtitles key; to avoid the shared per-IP anonymous quota they should log in (M2-T8 settings).
- The Origin check is not authentication: anyone can call the relay with a forged Origin. Impact is bounded (no keys held, allowlisted routes only; on the free plan the Worker simply stops at 100k requests/day). Add Workers rate limiting per client IP if abuse shows up.
- `localhost` dev origins are allowed in production on purpose (local development against the real relay).
- Subtitles are cached locally only (IndexedDB) for the user's own study; never redistributed by the project.
