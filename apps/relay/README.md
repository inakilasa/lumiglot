# @lumiglot/relay

Stateless Cloudflare Worker that lets the browser reach the OpenSubtitles API ([ADR-0002](../../docs/adr/0002-subtitle-api-access.md)).

- Forwards only `GET subtitles`, `POST download`, `POST login`, `GET infos/user` to `api.opensubtitles.com` (bodies validated), and `GET` of download links on OpenSubtitles https hosts (max 2 redirects, each re-checked).
- Holds **no keys**: the user's `Api-Key` / `Authorization` go to the API host only, never logged or stored.
- CORS only for the origins in `src/config.ts` (this is not authentication). No cookies, 4 KB request / 2 MB response caps, 15 s timeout, logs off.

Build tooling: `vite` + `@cloudflare/vite-plugin` bundle the Worker; `cf` deploys it. `workerd` install scripts are disabled (`allowBuilds` in pnpm-workspace.yaml) because deploys don't need it; enable it if you want `cf dev` locally.

## Project deployment
`https://lumiglot-relay.porton-7k2q.workers.dev` (maintainer's Cloudflare account) — the default `DEFAULT_RELAY_URL` in packages/providers.

## Self-host
Fork, edit `allowedOrigins` in `src/config.ts`, then from this folder: `pnpm deploy` (needs the `cf` CLI, logged in). Point Lumiglot's settings to your Worker URL.
