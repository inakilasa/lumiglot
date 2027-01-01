# Lumiglot for Jellyfin

A plugin for a Jellyfin server (10.11 and 12). It gives a film learner subtitles on the TV and turns
the phone into its remote, which also chooses, finds and times the film's subtitles. Design and limits: [ADR-0021](../../docs/adr/0021-jellyfin-plugin.md).
Installing and trying it (in Spanish): [guide](../../docs/prueba-complemento-jellyfin.md).

| Part | Runs in | Source |
| --- | --- | --- |
| Word engine | the server, in a JavaScript interpreter (Jint) | `src/engine` over `@lumiglot/nlp` and `@lumiglot/subtitles` |
| Layer over the film | Jellyfin's web client | `src/overlay` |
| Phone page, `/Lumiglot/` | the phone's browser | `src/remote` |
| Plugin | the server | `server` (C#) |

```sh
pnpm --filter @lumiglot/jellyfin build                # scripts → dist/
node apps/jellyfin/pack.ts out https://example.org    # zips + manifest.json (.NET SDK 10)
node apps/jellyfin/smoke.ts out                       # tries them in real servers (Docker)
```

A new release: raise `PluginBase` in `server/Lumiglot.Jellyfin.csproj`. Servers only update when the
version goes up. Merging to `main` publishes the catalog file with the web app.
