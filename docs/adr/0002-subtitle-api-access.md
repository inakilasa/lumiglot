# ADR-0002: Browser access to subtitle APIs
- Status: proposed — **blocked on terms review (human)**
- Date: 2026-12-15

## Context
M2-T4 spike: can the PWA call subtitle APIs directly from the browser, or does it need an optional self-hostable proxy (e.g. Cloudflare Worker)? Sources checked on 2026-12-15:

| Provider | Official API | Auth | Browser (CORS) | Quotas | Terms |
|---|---|---|---|---|---|
| OpenSubtitles | REST `api.opensubtitles.com` ([about the API](https://opensubtitles.tawk.help/article/about-the-api)) | API key from the user's "API Consumers" profile page; optional login JWT for higher quotas ([getting started](https://opensubtitles.tawk.help/article/getting-started)) | not documented; docs ask for an app-identifying `User-Agent`, which browsers do not let scripts set | search unlimited; downloads 5/24 h per IP anonymous, 10–20 (regular) to 1000 (VIP) per day logged in (pages disagree) | terms page returned 403; help centre only says it "welcomes developers to create and share API wrappers" — per-user keys, client-side use, caching, redistribution not stated |
| SubDL | `api.subdl.com/api/v1/subtitles` (old docs, key in query string) | API key | unknown | unknown | api-doc returned 403; no terms found |
| Podnapisi | no public API found | — | — | — | site unreachable (DNS) during the spike |

## Decision (proposed, not accepted)
1. **Manual upload stays the default provider** (M2-T6) — no third-party terms involved.
2. OpenSubtitles first, with **user-supplied keys** (stored locally) once its terms confirm that an open-source client may let each user use their own key.
3. Try direct browser calls first; if CORS or the `User-Agent` requirement blocks them, offer an **optional, self-hosted** proxy (Cloudflare Worker template the user deploys with their own key). Never a shared Lumiglot-run proxy holding keys.
4. Key sent in headers only (never in URLs); SubDL's query-string key would need the proxy.

## Open questions for a human (blocking M2-T4, M2-T5, M2-T7)
- OpenSubtitles terms: may an open-source PWA let each user paste their own API key? Is client-side (browser) use allowed? Any rules on caching subtitles locally, attribution, commercial use? Does a CORS preflight with `Api-Key` succeed?
- SubDL: current API docs and terms (key in query string?).
- Podnapisi: does a public API exist and under which terms?

## Consequences
Until answered, providers beyond manual upload are not implemented.
