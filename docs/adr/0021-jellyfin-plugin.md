# ADR-0021: A Jellyfin plugin, with the phone as its remote
- Status: accepted (publishing the package waits for the maintainer, see PROGRESS "Blockers")
- Date: 2026-12-31

## Context
The maintainer wants the app's features on the film itself, in their own Jellyfin, and the phone as
the controller. ADR-0017 (the app follows a Jellyfin session) needs an https server, because an https
page may not call an http address; most home servers are http. TV apps differ: some load the web
client from the server, others (Android TV, Roku, Swiftfin…) are native and run no script of ours.

Read on 2026-12-31 in the server's own assemblies (10.11.11 and 12.4, decompiled) and checked in both
servers with two browsers: what follows. **Not tried: a real TV, an iPhone, a real film.**

## Decision
1. **One plugin, two builds** (`net9.0` for 10.11, `net10.0` for 12): plugins built for one do not load
   in the other. Versions end in `.11` and `.12`, so the catalog offers the right one.
2. **The word logic is not rewritten in C#.** `src/engine` bundles `@lumiglot/nlp` and
   `@lumiglot/subtitles` and runs in Jint (BSD-2, no native code), without access to files, network
   or .NET. `Intl.Segmenter` is missing there: a small one is tested against the real one. A
   1 400-line film took 4.9 s the first time (2026-12-31, cloud machine); the result is kept on disk.
3. **Three ways onto the screen, one choice on the phone** (nothing, two languages, hard words):
   - *Layer*: a middleware adds one script tag to the web client's start page as it is served. No
     Jellyfin file changes. It draws over the picture and shows a word looked up on the phone.
   - *Tracks*: elsewhere, `.srt` files in Jellyfin's **own metadata folder** of the film, which it
     searches for subtitles besides the media folder. The media folder is never written.
   - A player learns of new tracks only when it starts, and adding them renumbers all of a film's
     streams. So the phone asks first, then opens the film again at the same second with the same
     audio (kept by its place, not its number).
4. **Tracks for the whole library are off by default.** Jellyfin's "Default" subtitle mode turns on
   any external track, for everyone in the house. When on, a nightly task adds them; when turned off,
   the next run removes them all.
5. **The phone page is served by the server itself** (`/Lumiglot/`): same origin, so http works. It
   uses the web client's session in that browser, else Quick Connect. No password field. On http there
   is no service worker, wake lock or microphone, so it is a remote, not the app.
6. **Time**: the plugin keeps the last position each *player* reported (the server's own estimates are
   ignored) and adds the time since. The phone asks once a second and runs its own clock in between.
7. **Orders** go through Jellyfin's remote-control API with the user's token: Jellyfin decides.
8. **Words** are stored per user on the server and leave as the app's own words file, with the same ids.

## Security
- Everything but the page and its files needs a signed-in user. API keys are refused (no user). A user
  sees only their own screens and words, and only films Jellyfin lets them see (tested with a second user).
- Page CSP: `default-src 'none'`, own scripts only, no framing. Subtitle text is only ever text.
- Adding tracks to a film changes it for the whole house: it needs Jellyfin's "manage subtitles" permission.
- The QR code holds the address and nothing secret.

## Consequences
- Good: works on http; same hints as the app; no telemetry, nothing leaves the server.
- Bad: C# and a second release line; level and languages are one setting for the whole server; the
  layer depends on names in Jellyfin's web client (`.htmlvideoplayer`, `.btnVideoOsdSettings`).
- Hard words only for English explained in Spanish; two languages for any pair. Picture subtitles
  (PGS, VobSub) cannot be read.
- Removing the plugin leaves tracks already added: turn the library option off and run the task first.

## Licence
Source: MIT. The package ships Jint and Acornima (BSD) and word data (CC BY-SA 4.0), named in
`NOTICE.txt`. It runs inside GPL software and links to its libraries without shipping them; the
built package is therefore offered under GPL-3.0 (`PACKAGE-LICENSE.txt` travels in the zip), the
cautious reading. Publishing it waits for the maintainer's yes.

## Alternatives rejected
- *File Transformation* or *JavaScript Injector* plugins for the script tag: another thing to install.
- Serving the whole app from the server: on http it loses offline, microphone and hashing.
- Writing next to the film: many servers mount media read-only, and it is the user's folder.
